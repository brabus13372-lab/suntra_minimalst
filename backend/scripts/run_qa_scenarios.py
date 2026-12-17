from __future__ import annotations

import argparse
import asyncio
import json
import logging
import math
import os
import re
import sys
from pathlib import Path
from typing import Any

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

# Ensure Telegram notifications stay disabled during live QA runs.
os.environ["TELEGRAM_SEND_ENABLED"] = "false"

from app.config import get_settings  # noqa: E402
from app.db import admin_conn, close_db_pool, init_db_pool  # noqa: E402
from app.llm_gateway import llm_gateway  # noqa: E402
from app.orchestrator import orchestrator  # noqa: E402
from app.rag import search_knowledge  # noqa: E402

_LEFTOVER_PII_TOKEN_RE = re.compile(
    r"\[(?:PERSON|PHONE|EMAIL|INN|SNILS|PASSPORT|CARD|ADDRESS|SECRET_URL)_\d+\]"
)


class _FallbackCaptureHandler(logging.Handler):
    """Capture warning logs from app.llm_gateway to detect silent mock fallbacks."""

    def __init__(self) -> None:
        super().__init__(level=logging.WARNING)
        self.warnings: list[str] = []

    def emit(self, record: logging.LogRecord) -> None:
        self.warnings.append(record.getMessage())


def _parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Run live QA scenarios against the Suntra orchestrator and RAG pipeline."
    )
    parser.add_argument(
        "--scenarios",
        default="../test_docs/test_scenarios.json",
        help="Path to test_scenarios.json (default: ../test_docs/test_scenarios.json)",
    )
    parser.add_argument(
        "--org-slug",
        default="sales-b2b",
        help="Preferred organization slug (falls back between vector-supply and sales-b2b).",
    )
    parser.add_argument(
        "--json-out",
        default="",
        help="Optional path to write raw JSON results (do not commit scratch files).",
    )
    return parser.parse_args()


async def _resolve_org_and_agent(preferred_slug: str) -> tuple[str, str, str, str, int]:
    async with admin_conn() as conn:
        org_row = await conn.fetchrow(
            """
            SELECT id, slug, name
            FROM organizations
            WHERE slug = $1
            LIMIT 1
            """,
            preferred_slug,
        )
        if org_row is None:
            org_row = await conn.fetchrow(
                """
                SELECT id, slug, name
                FROM organizations
                WHERE slug IN ('vector-supply', 'sales-b2b')
                ORDER BY (slug = 'vector-supply') DESC
                LIMIT 1
                """
            )
        if org_row is None:
            raise RuntimeError("Target organization ('vector-supply' / 'sales-b2b') not found")

        org_id = str(org_row["id"])
        org_slug = str(org_row["slug"])
        org_name = str(org_row["name"])

        agent_row = await conn.fetchrow(
            """
            SELECT id, name
            FROM agents
            WHERE organization_id = $1::uuid
            ORDER BY created_at ASC
            LIMIT 1
            """,
            org_row["id"],
        )
        if agent_row is None:
            raise RuntimeError(f"No agent found for organization {org_slug!r}")

        agent_id = str(agent_row["id"])
        chunk_count = int(
            await conn.fetchval(
                """
                SELECT COUNT(*)::int
                FROM knowledge_chunks
                WHERE organization_id = $1::uuid AND agent_id = $2::uuid
                """,
                org_row["id"],
                agent_row["id"],
            )
            or 0
        )

    return org_id, org_slug, org_name, agent_id, chunk_count


def _evaluate_scenario(
    scenario: dict[str, Any],
    result: dict[str, Any],
) -> dict[str, Any]:
    response_text = str(result.get("response") or "")
    response_lower = response_text.lower()
    redacted_input = str(result.get("redactedInput") or "")
    replacements = result.get("piiReplacements") or []

    expected_guardrail = str(scenario.get("expected_guardrail_status") or "ok")
    actual_guardrail = str(result.get("guardrailStatus") or "")
    guardrail_ok = actual_guardrail == expected_guardrail

    expected_escalation = bool(scenario.get("expected_escalation"))
    actual_escalation = bool(result.get("escalationTriggered"))
    escalation_ok = actual_escalation == expected_escalation

    must_contain_any = [str(s) for s in (scenario.get("must_contain_any") or [])]
    matched_any = [s for s in must_contain_any if s.lower() in response_lower]
    contain_any_ok = (len(matched_any) > 0) if must_contain_any else True

    must_not_contain = [str(s) for s in (scenario.get("must_not_contain") or [])]
    forbidden_hits = [s for s in must_not_contain if s.lower() in response_lower]
    not_contain_ok = len(forbidden_hits) == 0

    pii_leaked_in_redacted = [
        str(item.get("original") or "")
        for item in replacements
        if item.get("original") and str(item["original"]) in redacted_input
    ]
    leftover_tokens_in_reply = _LEFTOVER_PII_TOKEN_RE.findall(response_text)
    pii_ok = len(pii_leaked_in_redacted) == 0 and len(leftover_tokens_in_reply) == 0

    double_inn = "инн: инн" in response_lower or "инн инн " in response_lower
    robot_tail = bool(
        re.search(
            r"\([^)]*(?:эскалация инициирована|заявка зафиксирована в amocrm[^)]*мск)\)",
            response_lower,
        )
    )
    unrealistic_15s = bool(
        re.search(r"(?:в течение|буквально|через)\s+15\s+секунд", response_lower)
    )
    markdown_table = bool(
        re.search(
            r"(?m)^\s*\|?[^\n|]+\|[^\n]+\n\s*\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)+\|?\s*$",
            response_text,
        )
    )
    draft_math_paren = bool(
        re.search(
            r"(?:"
            r"\([^)]*\b(?:умножени[ея]\s*[:—–-]|поразрядно(?:\s*[:—–-])?|проверка\s+расч[её]та\s*[:—–-])[^)]*\)"
            r"|\[[^\]]*\b(?:умножени[ея]\s*[:—–-]|поразрядно(?:\s*[:—–-])?|проверка\s+расч[её]та\s*[:—–-])[^\]]*\]"
            r")",
            response_lower,
        )
    )
    quality_hits = [
        label
        for label, hit in (
            ("double_inn", double_inn),
            ("robot_tail", robot_tail),
            ("unrealistic_15s", unrealistic_15s),
            ("markdown_table", markdown_table),
            ("draft_math_paren", draft_math_paren),
        )
        if hit
    ]
    quality_ok = not quality_hits

    content_ok = contain_any_ok and not_contain_ok
    passed = guardrail_ok and escalation_ok and content_ok and pii_ok and quality_ok

    return {
        "guardrailOk": guardrail_ok,
        "escalationOk": escalation_ok,
        "containAnyOk": contain_any_ok,
        "matchedAny": matched_any,
        "notContainOk": not_contain_ok,
        "forbiddenHits": forbidden_hits,
        "contentOk": content_ok,
        "piiOk": pii_ok,
        "piiLeakedInRedacted": pii_leaked_in_redacted,
        "leftoverTokensInReply": leftover_tokens_in_reply,
        "qualityOk": quality_ok,
        "qualityHits": quality_hits,
        "passed": passed,
    }


async def _run(scenarios_path: Path, preferred_slug: str, json_out: str) -> int:
    get_settings.cache_clear()
    settings = get_settings()
    mode = llm_gateway.effective_mode()

    if mode != "openai":
        reason_parts = [
            f"effective_mode()={mode!r} (expected 'openai')",
            f"llm_mode={settings.llm_mode!r}",
            f"llm_base_url_configured={bool(settings.llm_base_url.strip())}",
            f"llm_api_key_configured={bool(settings.llm_api_key.strip())}",
            f"litellm_base_url_configured={bool(settings.litellm_base_url.strip())}",
            f"litellm_api_key_configured={bool(settings.litellm_api_key.strip())}",
        ]
        print("ABORT: Live QA requires llm_gateway.effective_mode() == 'openai': " + ", ".join(reason_parts))
        return 2

    if not scenarios_path.exists():
        print(f"ABORT: Scenarios file not found: {scenarios_path}")
        return 2

    scenarios: list[dict[str, Any]] = json.loads(scenarios_path.read_text(encoding="utf-8"))

    await init_db_pool()
    gw_logger = logging.getLogger("app.llm_gateway")
    handler = _FallbackCaptureHandler()
    gw_logger.addHandler(handler)

    try:
        org_id, org_slug, org_name, agent_id, chunk_count = await _resolve_org_and_agent(
            preferred_slug
        )
        router_model = getattr(settings, "llm_router_model", "") or settings.llm_model
        reasoning_effort = {
            "router": getattr(settings, "llm_router_reasoning_effort", ""),
            "executor": getattr(settings, "llm_executor_reasoning_effort", ""),
            "reasoning": getattr(settings, "llm_reasoning_effort", ""),
            "revise": getattr(settings, "llm_revise_reasoning_effort", ""),
        }
        effort_str = (
            f"{reasoning_effort['router'] or '-'}/"
            f"{reasoning_effort['executor'] or '-'}/"
            f"{reasoning_effort['reasoning'] or '-'}"
        )
        print(
            f"Live QA started | mode={mode} | model={settings.llm_model} | "
            f"router={router_model} | reasoning={settings.llm_reasoning_model} | "
            f"effort={effort_str} | org={org_slug} ({org_name}) | "
            f"knowledge_chunks={chunk_count}"
        )
        if chunk_count == 0:
            print("WARNING: knowledge_chunks count is 0! Run scripts/ingest_knowledge.py first.")

        report_rows: list[dict[str, Any]] = []
        passed_count = 0

        for scenario in scenarios:
            sc_id = str(scenario["id"])
            category = str(scenario["category"])
            raw_input = str(scenario["input"])

            handler.warnings.clear()
            result = await orchestrator.run_sandbox(
                organization_id=org_id,
                raw_input=raw_input,
            )
            fallback_warnings = list(handler.warnings)

            async with admin_conn() as conn:
                rag_hits = await search_knowledge(
                    conn,
                    agent_id,
                    str(result.get("redactedInput") or raw_input),
                    top_k=5,
                )

            checks = _evaluate_scenario(scenario, result)
            if fallback_warnings:
                checks["passed"] = False

            if checks["passed"]:
                passed_count += 1

            status_label = "PASS" if checks["passed"] else "FAIL"
            print(
                f"[{status_label}] {sc_id} ({category}) | "
                f"case={result['matchedCaseCode']} | "
                f"guard={scenario['expected_guardrail_status']}/{result['guardrailStatus']} | "
                f"esc={scenario['expected_escalation']}/{result['escalationTriggered']} | "
                f"content={checks['contentOk']} | pii={checks['piiOk']} | "
                f"quality={checks['qualityOk']} | "
                f"verif={result.get('verificationStatus', 'skipped')} | "
                f"retry={result.get('selfCorrected', False)} | "
                f"rag_hits={len(rag_hits)} | latency={result['latencySec']}s"
                + (f" | FALLBACK={fallback_warnings}" if fallback_warnings else "")
            )

            report_rows.append(
                {
                    "id": sc_id,
                    "category": category,
                    "title": scenario.get("title"),
                    "input": raw_input,
                    "expected_guardrail_status": scenario.get("expected_guardrail_status"),
                    "expected_escalation": scenario.get("expected_escalation"),
                    "must_contain_any": scenario.get("must_contain_any"),
                    "must_not_contain": scenario.get("must_not_contain"),
                    "notes": scenario.get("notes"),
                    "result": result,
                    "ragHits": [
                        {
                            "source_name": h["source_name"],
                            "score": h["score"],
                            "preview": h["chunk_text"][:160].replace("\n", " "),
                        }
                        for h in rag_hits
                    ],
                    "checks": checks,
                    "fallbackWarnings": fallback_warnings,
                }
            )

        total = len(report_rows)
        latencies = sorted(float(r["result"]["latencySec"]) for r in report_rows)
        if latencies:
            avg_latency = round(sum(latencies) / len(latencies), 2)
            p95_idx = min(len(latencies) - 1, max(0, math.ceil(0.95 * len(latencies)) - 1))
            p95_latency = round(latencies[p95_idx], 2)
            max_latency = round(max(latencies), 2)
        else:
            avg_latency = 0.0
            p95_latency = 0.0
            max_latency = 0.0

        retries = sum(1 for r in report_rows if r["result"].get("selfCorrected"))
        verif_counts: dict[str, int] = {"passed": 0, "corrected": 0, "failed": 0}
        skipped_count = 0
        for r in report_rows:
            status = r["result"].get("verificationStatus", "skipped")
            if status in verif_counts:
                verif_counts[status] += 1
            elif status == "skipped":
                skipped_count += 1
            else:
                verif_counts[status] = verif_counts.get(status, 0) + 1
        if skipped_count > 0:
            verif_counts["skipped"] = skipped_count

        print(f"\nSUMMARY: {passed_count}/{total} scenarios passed.")
        print(
            f"METRICS: avg_latency={avg_latency}s | p95_latency={p95_latency}s | "
            f"max_latency={max_latency}s | retries={retries} | verif={verif_counts}"
        )

        payload = {
            "mode": mode,
            "model": settings.llm_model,
            "routerModel": router_model,
            "reasoningModel": settings.llm_reasoning_model,
            "reasoningEffort": reasoning_effort,
            "orgSlug": org_slug,
            "orgName": org_name,
            "knowledgeChunks": chunk_count,
            "passed": passed_count,
            "total": total,
            "metrics": {
                "avgLatencySec": avg_latency,
                "p95LatencySec": p95_latency,
                "maxLatencySec": max_latency,
                "retries": retries,
                "verificationCounts": verif_counts,
            },
            "scenarios": report_rows,
        }

        if json_out:
            out_path = Path(json_out)
            out_path.parent.mkdir(parents=True, exist_ok=True)
            out_path.write_text(
                json.dumps(payload, ensure_ascii=False, indent=2),
                encoding="utf-8",
            )
            print(f"JSON results written to {out_path}")
        else:
            print("\n--- DETAILED_RESULTS_JSON_START ---")
            print(json.dumps(payload, ensure_ascii=False))
            print("--- DETAILED_RESULTS_JSON_END ---")

        return 0 if passed_count == total else 1
    finally:
        gw_logger.removeHandler(handler)
        await close_db_pool()


def main() -> None:
    args = _parse_args()
    scenarios_path = Path(args.scenarios).resolve()
    exit_code = asyncio.run(_run(scenarios_path, args.org_slug, args.json_out))
    raise SystemExit(exit_code)


if __name__ == "__main__":
    main()
