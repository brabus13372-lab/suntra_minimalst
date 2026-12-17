from __future__ import annotations

import asyncio
import hashlib
import inspect
import logging
import re
import secrets
import time
import uuid
from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any, Literal

import redis.asyncio as aioredis
from redis.exceptions import RedisError

from app.config import get_settings
from app.db import tenant_conn
from app.deps import normalize_profile_code, parse_jsonb
from app.guardrails import (
    _extract_discount_percentages,
    _sanitize_unrestored_pii_tokens,
    evaluate_deterministic_guardrails,
    refine_routed_case,
)
from app.input_sanitizer import normalize_homoglyphs, sanitize_incoming_text
from app.llm_gateway import llm_gateway
from app.output_verifier import VerificationResult, verify_generated_reply
from app.pii import get_ner_engine, scan_outbound_leaks
from app.pii_vault import pii_vault
from app.policy_engine import VerifiedFacts
from app.rag import load_all_agent_chunks, search_knowledge
from app.telegram import get_agent_telegram_token, notify_manager_escalation
from app.tool_gateway import ToolGatewayResult, tool_gateway

logger = logging.getLogger(__name__)

_AUTO_RESPONDER_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"автоответчик", re.IGNORECASE),
    re.compile(r"\[auto-?reply\]", re.IGNORECASE),
    re.compile(r"\bout\s+of\s+office\b", re.IGNORECASE),
    re.compile(r"\bauto-?responder\b", re.IGNORECASE),
)

_ACTIVE_PII_TOKEN_RE = re.compile(
    r"\[(?:PERSON|PHONE|EMAIL|INN|SNILS|PASSPORT|CARD|ADDRESS|SECRET_URL)_\d+\]"
)
_VALID_ACCESS_MODES = frozenset({"read-only", "read-write", "draft", "commit-blocked"})


class _RedisClientMixin:
    """Shared lazy Redis connection helper with automatic memory fallback."""

    def __init__(self) -> None:
        self._redis_client: aioredis.Redis | None = None
        self._redis_url_cached: str = ""
        self._redis_connected: bool = False

    async def _get_redis(self) -> aioredis.Redis | None:
        settings = get_settings()
        redis_url = settings.redis_url.strip()
        if not redis_url:
            self._redis_connected = False
            return None

        if self._redis_client is None or self._redis_url_cached != redis_url:
            if self._redis_client is not None:
                try:
                    await self._redis_client.aclose()
                except Exception:
                    pass
            self._redis_client = aioredis.from_url(
                redis_url,
                decode_responses=True,
                socket_connect_timeout=1.5,
                socket_timeout=1.5,
            )
            self._redis_url_cached = redis_url

        try:
            await self._redis_client.ping()
            self._redis_connected = True
            return self._redis_client
        except (RedisError, OSError):
            self._redis_connected = False
            return None


class IdempotencyStore(_RedisClientMixin):
    """Deduplicates incoming external messages using Redis NX+EX with in-memory TTL fallback."""

    def __init__(self) -> None:
        super().__init__()
        self._lock = asyncio.Lock()
        self._seen: dict[str, float] = {}

    @staticmethod
    def _key(org_id: str, external_message_id: str) -> str:
        return f"suntra:idem:{org_id}:{external_message_id}"

    async def claim(self, org_id: str, external_message_id: str) -> bool:
        """Atomically claim an external message ID; returns False if already seen."""
        settings = get_settings()
        ttl = max(1, int(settings.idempotency_ttl_seconds))
        key = self._key(org_id, external_message_id)

        client = await self._get_redis()
        if client is not None:
            try:
                created = await client.set(key, "1", nx=True, ex=ttl)
                return bool(created)
            except (RedisError, OSError):
                self._redis_connected = False

        now = time.monotonic()
        async with self._lock:
            if len(self._seen) > 4096:
                expired = [k for k, exp in self._seen.items() if exp <= now]
                for k in expired:
                    self._seen.pop(k, None)

            existing_exp = self._seen.get(key)
            if existing_exp is not None and existing_exp > now:
                return False

            self._seen[key] = now + ttl
            return True

    async def clear_all(self) -> None:
        """Clear all idempotency keys from Redis and memory."""
        client = await self._get_redis()
        if client is not None:
            try:
                keys = [k async for k in client.scan_iter(match="suntra:idem:*")]
                if keys:
                    await client.delete(*keys)
            except (RedisError, OSError):
                self._redis_connected = False

        async with self._lock:
            self._seen.clear()


class ChatCostGuard(_RedisClientMixin):
    """Per-chat sliding-window rate limiter and auto-responder loop detector."""

    def __init__(self) -> None:
        super().__init__()
        self._lock = asyncio.Lock()
        self._events: dict[str, list[tuple[float, str]]] = {}

    @staticmethod
    def _key(org_id: str, chat_id: str) -> str:
        return f"suntra:ratelimit:{org_id}:{chat_id}"

    @staticmethod
    def _hash_text(text: str) -> str:
        normalized = re.sub(r"\s+", " ", text.strip().lower())
        return hashlib.sha256(normalized.encode("utf-8")).hexdigest()[:16]

    @staticmethod
    def _is_auto_responder_text(text: str) -> bool:
        return any(pattern.search(text) for pattern in _AUTO_RESPONDER_PATTERNS)

    async def check_and_record(self, org_id: str, chat_id: str, text: str) -> tuple[bool, str]:
        """Verify chat rate limit and auto-responder loops; record message if allowed."""
        if self._is_auto_responder_text(text):
            return False, "auto_responder_detected"

        settings = get_settings()
        max_msgs = max(1, int(settings.chat_rate_limit_max))
        window_sec = max(1, int(settings.chat_rate_limit_window_seconds))
        key = self._key(org_id, chat_id)
        text_hash = self._hash_text(text)

        client = await self._get_redis()
        if client is not None:
            try:
                now_ts = time.time()
                cutoff = now_ts - window_sec
                await client.zremrangebyscore(key, 0, cutoff)
                members = await client.zrange(key, 0, -1)

                if len(members) >= max_msgs:
                    return False, "rate_limit_exceeded"

                identical_count = sum(1 for m in members if f":{text_hash}:" in str(m))
                if identical_count + 1 >= 4:
                    return False, "auto_responder_loop"

                member = f"{now_ts:.6f}:{text_hash}:{secrets.token_hex(4)}"
                pipe = client.pipeline()
                pipe.zadd(key, {member: now_ts})
                pipe.expire(key, window_sec)
                await pipe.execute()
                return True, "ok"
            except (RedisError, OSError):
                self._redis_connected = False

        now = time.monotonic()
        cutoff = now - window_sec
        async with self._lock:
            recent = [item for item in self._events.get(key, []) if item[0] > cutoff]
            if len(recent) >= max_msgs:
                self._events[key] = recent
                return False, "rate_limit_exceeded"

            identical_count = sum(1 for _, h in recent if h == text_hash)
            if identical_count + 1 >= 4:
                self._events[key] = recent
                return False, "auto_responder_loop"

            recent.append((now, text_hash))
            self._events[key] = recent
            return True, "ok"

    async def clear_all(self) -> None:
        """Clear all rate-limit tracking state from Redis and memory."""
        client = await self._get_redis()
        if client is not None:
            try:
                keys = [k async for k in client.scan_iter(match="suntra:ratelimit:*")]
                if keys:
                    await client.delete(*keys)
            except (RedisError, OSError):
                self._redis_connected = False

        async with self._lock:
            self._events.clear()


@dataclass(slots=True)
class _DebounceBuffer:
    texts: list[str] = field(default_factory=list)
    seq: int = 0


class DebounceCoalescer:
    """Coalesces rapid consecutive messages from the same chat into a single turn."""

    def __init__(self) -> None:
        self._lock = asyncio.Lock()
        self._buffers: dict[tuple[str, str], _DebounceBuffer] = {}

    async def push_and_wait(
        self,
        org_id: str,
        chat_id: str,
        text: str,
        wait_seconds: float,
    ) -> tuple[bool, str]:
        """Buffer message and sleep; only the final caller drains and returns (True, merged_text)."""
        if wait_seconds <= 0:
            return True, text

        key = (org_id, chat_id)
        async with self._lock:
            entry = self._buffers.setdefault(key, _DebounceBuffer())
            entry.texts.append(text)
            entry.seq += 1
            my_seq = entry.seq

        await asyncio.sleep(wait_seconds)

        async with self._lock:
            current = self._buffers.get(key)
            if current is None or current.seq != my_seq:
                return False, ""
            merged = "\n".join(current.texts)
            self._buffers.pop(key, None)
            return True, merged

    async def clear_all(self) -> None:
        """Clear all pending debounce buffers."""
        async with self._lock:
            self._buffers.clear()


class _ConversationLockManager:
    """Bounded per-conversation async lock map to serialize turns for the same dialog."""

    def __init__(self, max_entries: int = 4096) -> None:
        self._max_entries = max_entries
        self._locks: dict[tuple[str, str, str], asyncio.Lock] = {}

    def get_lock(
        self, org_id: str, channel_type: str, external_chat_id: str
    ) -> asyncio.Lock:
        key = (org_id, channel_type, external_chat_id)
        if len(self._locks) > self._max_entries:
            stale = [k for k, lk in self._locks.items() if k != key and not lk.locked()]
            for k in stale:
                self._locks.pop(k, None)
        return self._locks.setdefault(key, asyncio.Lock())

    def clear_all(self) -> None:
        """Remove all unlocked entries from the lock map."""
        stale = [k for k, lk in self._locks.items() if not lk.locked()]
        for k in stale:
            self._locks.pop(k, None)


def _get_field(obj: Any, *names: str, default: Any = None) -> Any:
    if obj is None:
        return default
    if isinstance(obj, Mapping):
        for name in names:
            if name in obj and obj[name] is not None:
                return obj[name]
        return default
    for name in names:
        val = getattr(obj, name, None)
        if val is not None:
            return val
    return default


def _default_case(
    code: str = "CASE-01",
    title: str = "Обработка обращения",
    category: str = "standard",
) -> dict[str, Any]:
    return {
        "code": code,
        "title": title,
        "category": category,
        "trigger_description": "",
        "behavior_instructions": "",
        "escalation_action": "",
        "target_model_tier": "smart",
    }


def _select_matched_case(cases_payload: list[dict[str, Any]], decision: Any) -> dict[str, Any]:
    target_code = str(
        _get_field(decision, "case_code", "matched_case_code", "code", default="")
    ).strip()
    if target_code:
        for item in cases_payload:
            if item.get("code") == target_code:
                return item
    if cases_payload:
        return cases_payload[0]
    return _default_case(
        code=target_code or "CASE-01",
        title=str(_get_field(decision, "case_title", "title", default="Обработка обращения")),
        category=str(_get_field(decision, "category", default="standard")),
    )


def _build_cases_payload(case_rows: list[Any]) -> list[dict[str, Any]]:
    return [
        {
            "id": str(c["id"]),
            "code": str(c["code"]),
            "title": str(c["title"]),
            "category": str(c["category"]),
            "trigger_description": str(c["trigger_description"]),
            "behavior_instructions": str(c["behavior_instructions"]),
            "escalation_action": str(c["escalation_action"]),
            "target_model_tier": str(c["target_model_tier"] or "smart"),
            "hit_count": int(c["hit_count"] or 0),
            "sample_prompts_json": parse_jsonb(c["sample_prompts_json"], []),
        }
        for c in case_rows
    ]


def _normalize_tool_calls(raw_calls: Any) -> list[dict[str, str]]:
    if not isinstance(raw_calls, list):
        return []
    normalized: list[dict[str, str]] = []
    for item in raw_calls:
        if isinstance(item, Mapping):
            raw_access = str(item.get("accessMode") or item.get("access_mode") or "read-only")
            access = raw_access if raw_access in _VALID_ACCESS_MODES else "read-only"
            normalized.append(
                {
                    "system": str(item.get("system") or "CRM"),
                    "action": str(item.get("action") or "lookup"),
                    "accessMode": access,
                    "result": str(item.get("result") or "ok"),
                }
            )
        elif hasattr(item, "system") and hasattr(item, "action"):
            raw_access = str(
                getattr(item, "access_mode", None)
                or getattr(item, "accessMode", None)
                or "read-only"
            )
            access = raw_access if raw_access in _VALID_ACCESS_MODES else "read-only"
            normalized.append(
                {
                    "system": str(getattr(item, "system") or "CRM"),
                    "action": str(getattr(item, "action") or "lookup"),
                    "accessMode": access,
                    "result": str(getattr(item, "result", None) or "ok"),
                }
            )
    return normalized


def _is_poisoned_agent_trace(raw_trace: Any) -> bool:
    trace = parse_jsonb(raw_trace, {})
    if not isinstance(trace, Mapping):
        return False

    guardrails_list = trace.get("guardrails")
    if isinstance(guardrails_list, list):
        for chk in guardrails_list:
            if (
                isinstance(chk, Mapping)
                and str(chk.get("rule") or "") == "Защита от prompt-injection"
                and str(chk.get("status") or "") == "blocked"
            ):
                return True

    applied_rule = str(trace.get("appliedRule") or "").lower()
    return "prompt-injection" in applied_rule


def _build_clean_history(hist_rows: list[Any]) -> list[dict[str, str]]:
    """Build chronological history dropping any prompt-injection-blocked turn (reply + preceding user msg)."""
    history: list[dict[str, str]] = []
    for row in reversed(hist_rows):
        raw_role = str(row["role"])
        mapped_role = "user" if raw_role in ("incoming", "client") else "assistant"
        content = str(row["redacted_content"] or row["content"] or "")

        if mapped_role == "assistant" and _is_poisoned_agent_trace(
            dict(row).get("trace_json")
        ):
            if history and history[-1]["role"] == "user":
                history.pop()
            continue

        if content.strip():
            history.append({"role": mapped_role, "content": content})
    return history


async def _is_monthly_token_budget_exceeded(
    conn: Any,
    org_uuid: uuid.UUID,
    monthly_limit: int,
) -> bool:
    """Return True when cumulative monthly tokens for the organization meet or exceed monthly_limit."""
    if not get_settings().enforce_token_budget or monthly_limit <= 0:
        return False

    total = await conn.fetchval(
        """
        SELECT COALESCE(
            SUM(
                COALESCE((metadata_json->>'tokensIn')::bigint, 0)
                + COALESCE((metadata_json->>'tokensOut')::bigint, 0)
            ),
            0
        )
        FROM audit_logs
        WHERE organization_id = $1::uuid
          AND action = 'orchestrator.message_processed'
          AND created_at >= date_trunc('month', now())
        """,
        org_uuid,
    )
    return int(total or 0) >= monthly_limit


def _build_empty_verified_facts(profile_code: str) -> VerifiedFacts:
    return VerifiedFacts(
        profile_code=profile_code,
        max_discount_pct=5.0,
        min_order_rub=0,
        catalog_items={},
        matched_items=[],
        quote_lines=[],
        subtotal_rub=None,
        applicable_discount_pct=0.0,
        below_min_order=False,
        free_tk_delivery=None,
        unknown_skus=[],
        dispatch_sla_note="",
        allowed_prices_rub=set(),
        allowed_skus=set(),
        prompt_block="",
    )


async def _call_generate_reply(
    *,
    organization_id: str,
    contour_type: str,
    profile_code: str,
    redacted_text: str,
    matched_case: dict[str, Any],
    agent_config: dict[str, Any],
    history: list[dict[str, str]],
    rag_chunks: list[dict[str, Any]],
    verified_facts_text: str,
    low_confidence_rag: bool,
    executed_actions: list[str],
    degraded_tools: bool,
) -> Any:
    fn = llm_gateway.generate_reply
    sig = inspect.signature(fn)
    params = sig.parameters
    accepts_var_kw = any(p.kind == inspect.Parameter.VAR_KEYWORD for p in params.values())

    kwargs: dict[str, Any] = {
        "org_id": organization_id,
        "contour_type": contour_type,
        "profile_code": profile_code,
        "redacted_text": redacted_text,
        "matched_case": matched_case,
        "agent_config": agent_config,
        "history": history,
        "rag_chunks": rag_chunks,
    }
    optional_kwargs: dict[str, Any] = {
        "verified_facts_text": verified_facts_text,
        "low_confidence_rag": low_confidence_rag,
        "executed_actions": executed_actions,
        "degraded_tools": degraded_tools,
    }
    for key, val in optional_kwargs.items():
        if accepts_var_kw or key in params:
            kwargs[key] = val

    return await fn(**kwargs)


async def _call_revise_reply(
    *,
    organization_id: str,
    contour_type: str,
    profile_code: str,
    redacted_text: str,
    draft_reply: str,
    correction_prompt: str,
    hard_issues: list[str],
    matched_case: dict[str, Any],
    agent_config: dict[str, Any],
    rag_chunks: list[dict[str, Any]],
    verified_facts_text: str,
    history: list[dict[str, str]],
    executed_actions: list[str],
    degraded_tools: bool,
) -> Any:
    revise_fn = getattr(llm_gateway, "revise_reply", None)
    if not callable(revise_fn):
        return None

    sig = inspect.signature(revise_fn)
    params = sig.parameters
    accepts_var_kw = any(p.kind == inspect.Parameter.VAR_KEYWORD for p in params.values())

    if accepts_var_kw:
        rev_kwargs: dict[str, Any] = {
            "org_id": organization_id,
            "contour_type": contour_type,
            "profile_code": profile_code,
            "redacted_text": redacted_text,
            "draft_reply": draft_reply,
            "correction_prompt": correction_prompt,
            "hard_issues": hard_issues,
            "matched_case": matched_case,
            "agent_config": agent_config,
            "rag_chunks": rag_chunks,
            "verified_facts_text": verified_facts_text,
        }
    else:
        candidate_map: dict[str, Any] = {
            "org_id": organization_id,
            "contour_type": contour_type,
            "profile_code": profile_code,
            "redacted_text": redacted_text,
            "user_text": redacted_text,
            "draft_reply": draft_reply,
            "previous_reply": draft_reply,
            "reply_text": draft_reply,
            "correction_prompt": correction_prompt,
            "hard_issues": hard_issues,
            "matched_case": matched_case,
            "agent_config": agent_config,
            "rag_chunks": rag_chunks,
            "verified_facts_text": verified_facts_text,
            "history": history,
            "executed_actions": executed_actions,
            "degraded_tools": degraded_tools,
        }
        rev_kwargs = {k: v for k, v in candidate_map.items() if k in params}

    return await revise_fn(**rev_kwargs)


async def _call_judge_grounding(
    *,
    organization_id: str,
    contour_type: str,
    profile_code: str,
    redacted_text: str,
    reply_text: str,
    verified_facts_text: str,
    rag_chunks: list[dict[str, Any]],
) -> tuple[bool, list[str], int, int, float] | None:
    judge_fn = getattr(llm_gateway, "judge_grounding", None)
    if not callable(judge_fn):
        return None

    sig = inspect.signature(judge_fn)
    params = sig.parameters
    accepts_var_kw = any(p.kind == inspect.Parameter.VAR_KEYWORD for p in params.values())

    if accepts_var_kw:
        judge_kwargs: dict[str, Any] = {
            "org_id": organization_id,
            "contour_type": contour_type,
            "profile_code": profile_code,
            "redacted_text": redacted_text,
            "reply_text": reply_text,
            "verified_facts_text": verified_facts_text,
            "rag_chunks": rag_chunks,
        }
    else:
        candidate_map: dict[str, Any] = {
            "org_id": organization_id,
            "contour_type": contour_type,
            "profile_code": profile_code,
            "redacted_text": redacted_text,
            "user_text": redacted_text,
            "reply_text": reply_text,
            "candidate_reply": reply_text,
            "verified_facts_text": verified_facts_text,
            "rag_chunks": rag_chunks,
        }
        judge_kwargs = {k: v for k, v in candidate_map.items() if k in params}

    return await judge_fn(**judge_kwargs)


class MessageOrchestrator:
    """Coordinates idempotency, rate limiting, debounce, safety pipeline, and persistence."""

    async def _run_safe_pipeline(
        self,
        *,
        organization_id: str,
        agent_uuid: uuid.UUID,
        chat_key: str,
        raw_text: str,
        contour_type: str,
        profile_code: str,
        agent_config: dict[str, Any],
        cases_payload: list[dict[str, Any]],
        history: list[dict[str, str]],
        token_budget_exceeded: bool = False,
    ) -> dict[str, Any]:
        settings = get_settings()
        t0 = time.monotonic()

        # Layer 1: Input sanitization & obfuscation telemetry
        sanitized = sanitize_incoming_text(raw_text, max_chars=settings.max_input_chars)

        # Layer 2: PII Vault redaction (152-FZ)
        redacted_text, pii_replacements, ner_engine = await pii_vault.redact_and_store(
            organization_id, chat_key, sanitized.clean_text
        )

        # Layer 3: Homoglyph normalization on redacted text for deterministic detection
        detection_text = normalize_homoglyphs(redacted_text)

        # Layer 4: Tenant RAG retrieval + full catalog load
        async with tenant_conn(organization_id) as conn:
            rag_chunks = await search_knowledge(
                conn,
                agent_uuid,
                redacted_text,
                top_k=5,
                min_score=settings.rag_min_score,
            )
            all_chunks = await load_all_agent_chunks(conn, agent_uuid)
        low_confidence_rag = len(rag_chunks) == 0

        allowed_originals = {
            str(item["original"])
            for item in pii_replacements
            if isinstance(item, Mapping) and item.get("original")
        }
        active_tokens = set(_ACTIVE_PII_TOKEN_RE.findall(redacted_text))
        kb_chunks_for_grounding = all_chunks if all_chunks else rag_chunks

        tokens_in = 0
        tokens_out = 0
        cost_usd = 0.0
        self_corrected = False
        executor_reply: Any = None
        route_decision: Any = None
        verification_result: VerificationResult | None = None

        if token_budget_exceeded:
            empty_facts = _build_empty_verified_facts(profile_code)
            tool_result = ToolGatewayResult(
                verified_facts=empty_facts,
                tool_calls=[],
                executed_actions=[],
                pending_commits=[],
                degraded=False,
                degraded_reason="",
            )
            verification_result = VerificationResult(
                status="skipped",  # type: ignore[arg-type]
                cleaned_text="",
                soft_issues=[],
                hard_issues=[],
                correction_prompt="",
            )
            matched_case = cases_payload[0] if cases_payload else _default_case()
            raw_reply_redacted = ""
            provider_failed = False
        else:
            # Layer 5: Preflight Tool Gateway & Policy Engine facts
            tool_result = await tool_gateway.run_preflight_tools(
                org_id=organization_id,
                profile_code=profile_code,
                contour_type=contour_type,
                user_text=redacted_text,
                detection_text=detection_text,
                agent_config=agent_config,
                rag_chunks=rag_chunks,
                all_chunks=all_chunks,
            )

            # Layer 6: Case routing + refinement + reply generation
            route_decision = await llm_gateway.route_case(
                org_id=organization_id,
                contour_type=contour_type,
                profile_code=profile_code,
                redacted_text=redacted_text,
                cases=cases_payload,
            )
            matched_case = _select_matched_case(cases_payload, route_decision)
            matched_case = refine_routed_case(
                detection_text=detection_text,
                matched_case=matched_case,
                cases_payload=cases_payload,
                profile_code=profile_code,
            )

            executor_reply = await _call_generate_reply(
                organization_id=organization_id,
                contour_type=contour_type,
                profile_code=profile_code,
                redacted_text=redacted_text,
                matched_case=matched_case,
                agent_config=agent_config,
                history=history,
                rag_chunks=rag_chunks,
                verified_facts_text=tool_result.verified_facts.prompt_block,
                low_confidence_rag=low_confidence_rag,
                executed_actions=tool_result.executed_actions,
                degraded_tools=tool_result.degraded,
            )

            provider_failed = bool(getattr(executor_reply, "provider_failed", False))
            tokens_in += int(_get_field(route_decision, "tokens_in", default=0) or 0) + int(
                _get_field(
                    executor_reply, "tokens_in", "input_tokens", "prompt_tokens", default=0
                )
                or 0
            )
            tokens_out += int(_get_field(route_decision, "tokens_out", default=0) or 0) + int(
                _get_field(
                    executor_reply,
                    "tokens_out",
                    "output_tokens",
                    "completion_tokens",
                    default=0,
                )
                or 0
            )
            cost_usd += float(
                _get_field(route_decision, "cost_usd", default=0.0) or 0.0
            ) + float(_get_field(executor_reply, "cost_usd", "cost", default=0.0) or 0.0)

            raw_reply_redacted = str(
                _get_field(
                    executor_reply,
                    "reply_text",
                    "text",
                    "content",
                    "response",
                    default="Ваш запрос принят в обработку.",
                )
            )

            # Layer 7: Deterministic OutputVerifier + bounded self-correction + optional LLM judge
            if settings.enable_output_verifier and not provider_failed:
                verification_result = verify_generated_reply(
                    reply_text=raw_reply_redacted,
                    user_text=redacted_text,
                    detection_text=detection_text,
                    profile_code=profile_code,
                    verified_facts=tool_result.verified_facts,
                    rag_chunks=kb_chunks_for_grounding,
                    tool_result=tool_result,
                    allowed_pii_originals=allowed_originals,
                    active_pii_tokens=active_tokens,
                )

                if verification_result.hard_issues and settings.max_verifier_retries > 0:
                    revise_reply_obj = await _call_revise_reply(
                        organization_id=organization_id,
                        contour_type=contour_type,
                        profile_code=profile_code,
                        redacted_text=redacted_text,
                        draft_reply=verification_result.cleaned_text,
                        correction_prompt=verification_result.correction_prompt,
                        hard_issues=verification_result.hard_issues,
                        matched_case=matched_case,
                        agent_config=agent_config,
                        rag_chunks=rag_chunks,
                        verified_facts_text=tool_result.verified_facts.prompt_block,
                        history=history,
                        executed_actions=tool_result.executed_actions,
                        degraded_tools=tool_result.degraded,
                    )
                    if revise_reply_obj is not None:
                        tokens_in += int(
                            _get_field(
                                revise_reply_obj,
                                "tokens_in",
                                "input_tokens",
                                "prompt_tokens",
                                default=0,
                            )
                            or 0
                        )
                        tokens_out += int(
                            _get_field(
                                revise_reply_obj,
                                "tokens_out",
                                "output_tokens",
                                "completion_tokens",
                                default=0,
                            )
                            or 0
                        )
                        cost_usd += float(
                            _get_field(revise_reply_obj, "cost_usd", "cost", default=0.0)
                            or 0.0
                        )
                        if bool(getattr(revise_reply_obj, "provider_failed", False)):
                            provider_failed = True
                        else:
                            revised_text = str(
                                _get_field(
                                    revise_reply_obj,
                                    "reply_text",
                                    "text",
                                    "content",
                                    "response",
                                    default=verification_result.cleaned_text,
                                )
                            )
                            retry_verif = verify_generated_reply(
                                reply_text=revised_text,
                                user_text=redacted_text,
                                detection_text=detection_text,
                                profile_code=profile_code,
                                verified_facts=tool_result.verified_facts,
                                rag_chunks=kb_chunks_for_grounding,
                                tool_result=tool_result,
                                allowed_pii_originals=allowed_originals,
                                active_pii_tokens=active_tokens,
                            )
                            if not retry_verif.hard_issues:
                                verification_result = VerificationResult(
                                    status="corrected",
                                    cleaned_text=retry_verif.cleaned_text,
                                    soft_issues=list(
                                        dict.fromkeys(
                                            verification_result.soft_issues
                                            + verification_result.hard_issues
                                            + retry_verif.soft_issues
                                        )
                                    ),
                                    hard_issues=[],
                                    correction_prompt="",
                                )
                                self_corrected = True
                            else:
                                verification_result = retry_verif

                if (
                    settings.enable_llm_judge
                    and not provider_failed
                    and verification_result.status != "failed"
                ):
                    judge_res = await _call_judge_grounding(
                        organization_id=organization_id,
                        contour_type=contour_type,
                        profile_code=profile_code,
                        redacted_text=redacted_text,
                        reply_text=verification_result.cleaned_text,
                        verified_facts_text=tool_result.verified_facts.prompt_block,
                        rag_chunks=rag_chunks,
                    )
                    if judge_res is not None:
                        grounded, unsupported, j_in, j_out, j_cost = judge_res
                        tokens_in += int(j_in or 0)
                        tokens_out += int(j_out or 0)
                        cost_usd += float(j_cost or 0.0)
                        if not grounded:
                            verification_result.status = "failed"
                            for item in unsupported or []:
                                issue_str = str(item)
                                if (
                                    issue_str
                                    and issue_str not in verification_result.hard_issues
                                ):
                                    verification_result.hard_issues.append(issue_str)

        candidate_reply = (
            verification_result.cleaned_text
            if (
                verification_result is not None
                and verification_result.status in ("passed", "corrected")
                and verification_result.cleaned_text.strip()
            )
            else raw_reply_redacted
        )

        # Layer 8: Deterministic Guardrails & HITL / Commit / Fail-Closed gates
        guard = evaluate_deterministic_guardrails(
            redacted_text,
            candidate_reply,
            matched_case,
            agent_config,
            profile_code,
            detection_text=detection_text,
            had_obfuscation=sanitized.had_obfuscation,
            obfuscation_flags=sanitized.obfuscation_flags,
            verification_result=verification_result,
            tool_result=tool_result,
            provider_failed=provider_failed,
            token_budget_exceeded=token_budget_exceeded,
            low_confidence_rag=low_confidence_rag,
        )
        guardrail_status: Literal["ok", "blocked"] = guard["guardrail_status"]
        guardrail_note = str(guard["guardrail_note"])
        requires_hitl = bool(guard["requires_hitl"])
        escalation_triggered = bool(guard["escalation_triggered"])
        safe_reply_redacted = str(guard["safe_reply_text"])

        # Restore PII tokens and run final outbound leak check
        final_reply = await pii_vault.restore(
            organization_id, chat_key, safe_reply_redacted
        )
        final_reply, unrestored_pii_count = _sanitize_unrestored_pii_tokens(final_reply)
        if unrestored_pii_count > 0:
            logger.warning(
                "Sanitized %d unrestored PII token(s) in outgoing reply for org=%s chat=%s",
                unrestored_pii_count,
                organization_id,
                chat_key,
            )

        allowed_context_text = "\n".join(
            str(c.get("chunk_text") or "") for c in kb_chunks_for_grounding
        )
        leak_check = scan_outbound_leaks(
            final_reply,
            allowed_originals=allowed_originals,
            allowed_context_text=allowed_context_text,
        )
        if leak_check.leak_detected:
            final_reply = leak_check.sanitized_text

        latency_sec = round(max(0.01, time.monotonic() - t0), 2)
        cost_usd = round(cost_usd, 6)

        matched_case_code = str(matched_case.get("code") or "CASE-01")
        matched_case_title = str(matched_case.get("title") or "Обработка обращения")

        rag_sources_raw = _get_field(executor_reply, "rag_sources", default=None)
        if isinstance(rag_sources_raw, list):
            rag_sources = [str(s) for s in rag_sources_raw]
        else:
            intel = agent_config.get("intelligence")
            raw_cfg_rag = intel.get("ragSources", []) if isinstance(intel, dict) else []
            rag_sources = (
                [str(s) for s in raw_cfg_rag] if isinstance(raw_cfg_rag, list) else []
            )

        tool_calls = _normalize_tool_calls(getattr(tool_result, "tool_calls", []))
        if not tool_calls and executor_reply is not None:
            tool_calls = _normalize_tool_calls(
                _get_field(executor_reply, "tool_calls", default=[])
            )

        model_tier_label = str(
            _get_field(
                executor_reply,
                "model_tier_label",
                "model_alias",
                "model",
                default=(
                    "Strict RU LLM · Контур Б"
                    if contour_type in ("cloud-ru-strict", "on-premise")
                    else "RU Cloud LLM · Контур А (ZDR)"
                ),
            )
        )
        applied_rule = str(
            _get_field(executor_reply, "applied_rule", default=guardrail_note)
            or guardrail_note
        )
        if guardrail_status == "blocked":
            applied_rule = guardrail_note

        verification_status = (
            str(verification_result.status)
            if verification_result is not None
            else "skipped"
        )
        if verification_status not in ("passed", "corrected", "failed", "skipped"):
            verification_status = "skipped"

        verification_issues = (
            list(
                dict.fromkeys(
                    [*verification_result.soft_issues, *verification_result.hard_issues]
                )
            )
            if verification_result is not None
            else []
        )

        return {
            "redacted_text": redacted_text,
            "pii_replacements": pii_replacements,
            "pii_masked_count": len(pii_replacements),
            "ner_engine": ner_engine or get_ner_engine(),
            "matched_case": matched_case,
            "matched_case_code": matched_case_code,
            "matched_case_title": matched_case_title,
            "applied_rule": applied_rule,
            "guardrail_status": guardrail_status,
            "guardrail_note": guardrail_note,
            "requires_hitl": requires_hitl,
            "escalation_triggered": escalation_triggered,
            "safe_reply_redacted": safe_reply_redacted,
            "final_reply": final_reply,
            "checks": guard["checks"],
            "rag_sources": rag_sources,
            "tool_calls": tool_calls,
            "model_tier_label": model_tier_label,
            "tokens_in": tokens_in,
            "tokens_out": tokens_out,
            "cost_usd": cost_usd,
            "latency_sec": latency_sec,
            "verification_status": verification_status,
            "self_corrected": self_corrected,
            "verification_issues": verification_issues,
        }

    async def handle_incoming_message(
        self,
        *,
        organization_id: str,
        agent_id: str,
        channel_type: str,
        external_chat_id: str,
        external_message_id: str,
        sender_name: str,
        text: str,
        debounce_override: float | None = None,
    ) -> dict[str, Any]:
        # 1. Idempotency check
        if not await idempotency_store.claim(organization_id, external_message_id):
            return {
                "status": "duplicate",
                "conversationId": None,
                "messageId": None,
                "matchedCaseCode": None,
                "guardrailStatus": None,
                "piiMaskedCount": 0,
                "replyText": None,
                "outboundSent": False,
            }

        # 2. Cost guard & auto-responder loop detection
        allowed, _rate_reason = await chat_cost_guard.check_and_record(
            organization_id, external_chat_id, text
        )
        if not allowed:
            return {
                "status": "rate_limited",
                "conversationId": None,
                "messageId": None,
                "matchedCaseCode": None,
                "guardrailStatus": "blocked",
                "piiMaskedCount": 0,
                "replyText": None,
                "outboundSent": False,
            }

        # 3. Debounce coalescing
        settings = get_settings()
        wait_seconds = (
            settings.debounce_seconds if debounce_override is None else float(debounce_override)
        )
        is_leader, merged_text = await debounce_coalescer.push_and_wait(
            organization_id, external_chat_id, text, wait_seconds
        )
        if not is_leader:
            return {
                "status": "ignored",
                "conversationId": None,
                "messageId": None,
                "matchedCaseCode": None,
                "guardrailStatus": None,
                "piiMaskedCount": 0,
                "replyText": None,
                "outboundSent": False,
            }

        org_uuid = uuid.UUID(organization_id)
        agent_uuid = uuid.UUID(agent_id)
        clean_sender = sender_name.strip() or f"Клиент {external_chat_id}"
        now_hhmm = datetime.now(UTC).strftime("%H:%M")

        conv_lock = conversation_locks.get_lock(
            organization_id, channel_type, external_chat_id
        )
        async with conv_lock:
            human_takeover_msg_id: str | None = None
            human_takeover_agent_name = "Suntra Agent"

            # 4. Load tenant context, ensure conversation, handle paused & human takeover
            async with tenant_conn(organization_id) as conn:
                org_row = await conn.fetchrow(
                    """
                    SELECT id, contour_type, monthly_token_limit
                    FROM organizations
                    WHERE id = $1::uuid
                    LIMIT 1
                    """,
                    org_uuid,
                )
                if org_row is None:
                    raise ValueError(f"Organization {organization_id} not found")

                agent_row = await conn.fetchrow(
                    """
                    SELECT id, name, status, profile_code, config_json, version
                    FROM agents
                    WHERE id = $1::uuid AND organization_id = $2::uuid
                    LIMIT 1
                    """,
                    agent_uuid,
                    org_uuid,
                )
                if agent_row is None:
                    raise ValueError(
                        f"Agent {agent_id} not found for organization {organization_id}"
                    )

                case_rows = await conn.fetch(
                    """
                    SELECT
                        id, code, title, category, trigger_description, behavior_instructions,
                        escalation_action, target_model_tier, hit_count, sample_prompts_json
                    FROM agent_cases
                    WHERE agent_id = $1::uuid AND is_active = true
                    ORDER BY code ASC
                    """,
                    agent_uuid,
                )

                conv_row = await conn.fetchrow(
                    """
                    SELECT id, status
                    FROM conversations
                    WHERE agent_id = $1::uuid AND channel_type = $2 AND external_chat_id = $3
                    ORDER BY started_at ASC
                    LIMIT 1
                    """,
                    agent_uuid,
                    channel_type,
                    external_chat_id,
                )
                if conv_row is None:
                    conv_row = await conn.fetchrow(
                        """
                        INSERT INTO conversations (
                            organization_id, agent_id, channel_type, external_chat_id,
                            contact_display_name, contact_meta, status, primary_case_code,
                            primary_case_title, preview, display_updated_at
                        )
                        VALUES (
                            $1::uuid, $2::uuid, $3, $4, $5, $6,
                            'resolved_by_ai', 'CASE-01', '', $7, 'Только что'
                        )
                        RETURNING id, status
                        """,
                        org_uuid,
                        agent_uuid,
                        channel_type,
                        external_chat_id,
                        clean_sender,
                        f"{channel_type} · {external_chat_id}",
                        merged_text[:140],
                    )
                conv_id: uuid.UUID = conv_row["id"]

                if str(agent_row["status"]) == "paused":
                    incoming_row = await conn.fetchrow(
                        """
                        INSERT INTO messages (
                            conversation_id, organization_id, external_id, role, author,
                            display_timestamp, content, redacted_content, approval_status
                        )
                        VALUES ($1::uuid, $2::uuid, $3, 'incoming', $4, $5, $6, NULL, 'not_required')
                        RETURNING id
                        """,
                        conv_id,
                        org_uuid,
                        external_message_id,
                        clean_sender,
                        now_hhmm,
                        merged_text,
                    )
                    await conn.execute(
                        """
                        UPDATE conversations
                        SET preview = $1, display_updated_at = 'Только что', updated_at = now()
                        WHERE id = $2::uuid
                        """,
                        merged_text[:140],
                        conv_id,
                    )
                    await conn.execute(
                        """
                        INSERT INTO audit_logs (
                            organization_id, actor_type, actor_id, action, target_id, metadata_json
                        )
                        VALUES ($1::uuid, 'system', $2, 'agent.paused_skipped', $3, $4::jsonb)
                        """,
                        org_uuid,
                        f"{channel_type}:{external_chat_id}",
                        str(conv_id),
                        {
                            "agentId": str(agent_uuid),
                            "conversationId": str(conv_id),
                            "messageId": str(incoming_row["id"]),
                            "externalMessageId": external_message_id,
                        },
                    )
                    return {
                        "status": "paused",
                        "conversationId": str(conv_id),
                        "messageId": str(incoming_row["id"]),
                        "matchedCaseCode": None,
                        "guardrailStatus": None,
                        "piiMaskedCount": 0,
                        "replyText": None,
                        "outboundSent": False,
                    }

                if str(conv_row["status"]) == "escalated_to_human":
                    incoming_row = await conn.fetchrow(
                        """
                        INSERT INTO messages (
                            conversation_id, organization_id, external_id, role, author,
                            display_timestamp, content, redacted_content, approval_status
                        )
                        VALUES ($1::uuid, $2::uuid, $3, 'incoming', $4, $5, $6, NULL, 'not_required')
                        RETURNING id
                        """,
                        conv_id,
                        org_uuid,
                        external_message_id,
                        clean_sender,
                        now_hhmm,
                        merged_text,
                    )
                    await conn.execute(
                        """
                        UPDATE conversations
                        SET preview = $1, display_updated_at = 'Только что', updated_at = now()
                        WHERE id = $2::uuid
                        """,
                        merged_text[:140],
                        conv_id,
                    )
                    await conn.execute(
                        """
                        INSERT INTO audit_logs (
                            organization_id, actor_type, actor_id, action, target_id, metadata_json
                        )
                        VALUES ($1::uuid, 'system', $2, 'orchestrator.human_takeover_skipped', $3, $4::jsonb)
                        """,
                        org_uuid,
                        f"{channel_type}:{external_chat_id}",
                        str(conv_id),
                        {
                            "agentId": str(agent_uuid),
                            "conversationId": str(conv_id),
                            "messageId": str(incoming_row["id"]),
                            "externalMessageId": external_message_id,
                        },
                    )
                    human_takeover_msg_id = str(incoming_row["id"])
                    human_takeover_agent_name = str(agent_row["name"] or "Suntra Agent")

                if human_takeover_msg_id is None:
                    hist_rows = await conn.fetch(
                        """
                        SELECT role, content, redacted_content, trace_json
                        FROM messages
                        WHERE conversation_id = $1::uuid
                        ORDER BY created_at DESC, (role IN ('agent', 'operator', 'system')) DESC, id DESC
                        LIMIT 10
                        """,
                        conv_id,
                    )
                    monthly_limit = int(dict(org_row).get("monthly_token_limit") or 0)
                    token_budget_exceeded = await _is_monthly_token_budget_exceeded(
                        conn, org_uuid, monthly_limit
                    )

            if human_takeover_msg_id is not None:
                if (
                    settings.telegram_send_enabled
                    and settings.telegram_manager_chat_id.strip()
                ):
                    try:
                        bot_token = await get_agent_telegram_token(agent_uuid)
                        if bot_token:
                            await notify_manager_escalation(
                                bot_token,
                                settings.telegram_manager_chat_id.strip(),
                                agent_name=human_takeover_agent_name,
                                sender_name=clean_sender,
                                case_code="HANDOFF",
                                case_title="Диалог на ручном сопровождении",
                                reason="Новое сообщение клиента в перехваченном диалоге (human_takeover).",
                                original_text=merged_text,
                                draft_reply="Автоответ отключён: диалог ведёт оператор.",
                                conversation_id=str(conv_id),
                            )
                    except Exception as exc:
                        logger.warning(
                            "Failed to notify Telegram manager on human takeover for dialog %s: %s",
                            conv_id,
                            exc,
                        )
                return {
                    "status": "human_takeover",
                    "conversationId": str(conv_id),
                    "messageId": human_takeover_msg_id,
                    "matchedCaseCode": None,
                    "guardrailStatus": None,
                    "piiMaskedCount": 0,
                    "replyText": None,
                    "outboundSent": False,
                }

            contour_type = str(org_row["contour_type"] or "cloud-ru-152")
            profile_code = normalize_profile_code(agent_row["profile_code"])
            agent_name = str(agent_row["name"] or "Suntra Agent")
            agent_config_raw = parse_jsonb(agent_row["config_json"], {})
            agent_config: dict[str, Any] = (
                agent_config_raw if isinstance(agent_config_raw, dict) else {}
            )

            cases_payload = _build_cases_payload(case_rows)
            history = _build_clean_history(hist_rows)

            # 5-8. Run unified 8-layer safety pipeline
            pipeline = await self._run_safe_pipeline(
                organization_id=organization_id,
                agent_uuid=agent_uuid,
                chat_key=external_chat_id,
                raw_text=merged_text,
                contour_type=contour_type,
                profile_code=profile_code,
                agent_config=agent_config,
                cases_payload=cases_payload,
                history=history,
                token_budget_exceeded=token_budget_exceeded,
            )

            redacted_text = str(pipeline["redacted_text"])
            matched_case_code = str(pipeline["matched_case_code"])
            matched_case_title = str(pipeline["matched_case_title"])
            guardrail_status = pipeline["guardrail_status"]
            guardrail_note = str(pipeline["guardrail_note"])
            requires_hitl = bool(pipeline["requires_hitl"])
            escalation_triggered = bool(pipeline["escalation_triggered"])
            safe_reply_redacted = str(pipeline["safe_reply_redacted"])
            final_reply = str(pipeline["final_reply"])
            pii_masked_count = int(pipeline["pii_masked_count"])
            tokens_in = int(pipeline["tokens_in"])
            tokens_out = int(pipeline["tokens_out"])
            cost_usd = float(pipeline["cost_usd"])

            trace_json: dict[str, Any] = {
                "caseCode": matched_case_code,
                "caseTitle": matched_case_title,
                "appliedRule": pipeline["applied_rule"],
                "latencySec": pipeline["latency_sec"],
                "piiMaskedCount": pii_masked_count,
                "ragSources": pipeline["rag_sources"],
                "toolCalls": pipeline["tool_calls"],
                "guardrails": pipeline["checks"],
                "modelTierLabel": pipeline["model_tier_label"],
                "tokensIn": tokens_in,
                "tokensOut": tokens_out,
                "costUsd": cost_usd,
                "nerEngine": pipeline["ner_engine"],
                "llmMode": llm_gateway.effective_mode(),
                "verificationStatus": pipeline["verification_status"],
                "selfCorrected": pipeline["self_corrected"],
                "verificationIssues": pipeline["verification_issues"],
            }

            conv_status = (
                "awaiting_approval"
                if requires_hitl
                else ("escalated_to_human" if escalation_triggered else "resolved_by_ai")
            )
            approval_status = "pending" if requires_hitl else "not_required"

            # 9. Persist messages, conversation state, case hit_count, and audit log
            async with tenant_conn(organization_id) as conn:
                await conn.execute(
                    """
                    INSERT INTO messages (
                        conversation_id, organization_id, external_id, role, author,
                        display_timestamp, content, redacted_content, approval_status
                    )
                    VALUES ($1::uuid, $2::uuid, $3, 'incoming', $4, $5, $6, $7, 'not_required')
                    """,
                    conv_id,
                    org_uuid,
                    external_message_id,
                    clean_sender,
                    now_hhmm,
                    merged_text,
                    redacted_text,
                )

                outgoing_row = await conn.fetchrow(
                    """
                    INSERT INTO messages (
                        conversation_id, organization_id, external_id, role, author,
                        display_timestamp, content, redacted_content, trace_json, approval_status, created_at
                    )
                    VALUES ($1::uuid, $2::uuid, NULL, 'agent', $3, $4, $5, $6, $7::jsonb, $8, now() + interval '1 millisecond')
                    RETURNING id
                    """,
                    conv_id,
                    org_uuid,
                    agent_name,
                    now_hhmm,
                    final_reply,
                    safe_reply_redacted,
                    trace_json,
                    approval_status,
                )
                outgoing_msg_id = str(outgoing_row["id"])

                await conn.execute(
                    """
                    UPDATE conversations
                    SET status = $1,
                        primary_case_code = $2,
                        primary_case_title = $3,
                        preview = $4,
                        display_updated_at = 'Только что',
                        updated_at = now()
                    WHERE id = $5::uuid
                    """,
                    conv_status,
                    matched_case_code,
                    matched_case_title,
                    final_reply[:140],
                    conv_id,
                )

                await conn.execute(
                    """
                    UPDATE agent_cases
                    SET hit_count = hit_count + 1
                    WHERE agent_id = $1::uuid AND code = $2
                    """,
                    agent_uuid,
                    matched_case_code,
                )

                await conn.execute(
                    """
                    INSERT INTO audit_logs (
                        organization_id, actor_type, actor_id, action, target_id, metadata_json
                    )
                    VALUES ($1::uuid, 'system', $2, 'orchestrator.message_processed', $3, $4::jsonb)
                    """,
                    org_uuid,
                    f"{channel_type}:{external_chat_id}",
                    outgoing_msg_id,
                    {
                        "conversationId": str(conv_id),
                        "messageId": outgoing_msg_id,
                        "matchedCaseCode": matched_case_code,
                        "guardrailStatus": guardrail_status,
                        "requiresHitl": requires_hitl,
                        "escalationTriggered": escalation_triggered,
                        "piiMaskedCount": pii_masked_count,
                        "nerEngine": trace_json["nerEngine"],
                        "llmMode": trace_json["llmMode"],
                        "tokensIn": tokens_in,
                        "tokensOut": tokens_out,
                        "costUsd": cost_usd,
                        "verificationStatus": trace_json["verificationStatus"],
                        "selfCorrected": trace_json["selfCorrected"],
                    },
                )

            if (
                (requires_hitl or escalation_triggered)
                and settings.telegram_send_enabled
                and settings.telegram_manager_chat_id.strip()
            ):
                try:
                    bot_token = await get_agent_telegram_token(agent_uuid)
                    if bot_token:
                        await notify_manager_escalation(
                            bot_token,
                            settings.telegram_manager_chat_id.strip(),
                            agent_name=agent_name,
                            sender_name=clean_sender,
                            case_code=matched_case_code,
                            case_title=matched_case_title,
                            reason=guardrail_note,
                            original_text=merged_text,
                            draft_reply=final_reply,
                            conversation_id=str(conv_id),
                        )
                except Exception as exc:
                    logger.warning(
                        "Failed to notify Telegram manager for dialog %s: %s", conv_id, exc
                    )

            return {
                "status": "awaiting_approval" if requires_hitl else "ok",
                "conversationId": str(conv_id),
                "messageId": outgoing_msg_id,
                "matchedCaseCode": matched_case_code,
                "guardrailStatus": guardrail_status,
                "piiMaskedCount": pii_masked_count,
                "replyText": final_reply,
                "outboundSent": False,
            }

    async def run_sandbox(self, *, organization_id: str, raw_input: str) -> dict[str, Any]:
        """Execute the unified 8-layer safety pipeline in sandbox mode."""
        original_input = raw_input.strip()
        org_uuid = uuid.UUID(organization_id)

        async with tenant_conn(organization_id) as conn:
            org_row = await conn.fetchrow(
                """
                SELECT id, contour_type, monthly_token_limit
                FROM organizations
                WHERE id = $1::uuid
                LIMIT 1
                """,
                org_uuid,
            )
            if org_row is None:
                raise ValueError(f"Organization {organization_id} not found")

            agent_row = await conn.fetchrow(
                """
                SELECT id, profile_code, config_json
                FROM agents
                WHERE organization_id = $1::uuid
                ORDER BY created_at ASC
                LIMIT 1
                """,
                org_uuid,
            )
            if agent_row is None:
                raise ValueError(f"Agent not found for organization {organization_id}")

            case_rows = await conn.fetch(
                """
                SELECT
                    id, code, title, category, trigger_description, behavior_instructions,
                    escalation_action, target_model_tier, hit_count, sample_prompts_json
                FROM agent_cases
                WHERE agent_id = $1::uuid AND is_active = true
                ORDER BY code ASC
                """,
                agent_row["id"],
            )

            monthly_limit = int(dict(org_row).get("monthly_token_limit") or 0)
            token_budget_exceeded = await _is_monthly_token_budget_exceeded(
                conn, org_uuid, monthly_limit
            )

        contour_type = str(org_row["contour_type"] or "cloud-ru-152")
        profile_code = normalize_profile_code(agent_row["profile_code"])
        agent_config_raw = parse_jsonb(agent_row["config_json"], {})
        agent_config: dict[str, Any] = (
            agent_config_raw if isinstance(agent_config_raw, dict) else {}
        )
        cases_payload = _build_cases_payload(case_rows)

        sandbox_chat_id = f"sandbox:{uuid.uuid4()}"
        pipeline = await self._run_safe_pipeline(
            organization_id=organization_id,
            agent_uuid=agent_row["id"],
            chat_key=sandbox_chat_id,
            raw_text=original_input,
            contour_type=contour_type,
            profile_code=profile_code,
            agent_config=agent_config,
            cases_payload=cases_payload,
            history=[],
            token_budget_exceeded=token_budget_exceeded,
        )

        matched_case = pipeline["matched_case"]
        raw_category = str(matched_case.get("category") or "standard")
        category: Literal["standard", "guardrail", "escalation"] = (
            raw_category
            if raw_category in ("standard", "guardrail", "escalation")
            else "standard"  # type: ignore[assignment]
        )

        return {
            "originalInput": original_input,
            "redactedInput": pipeline["redacted_text"],
            "piiReplacements": pipeline["pii_replacements"],
            "matchedCaseCode": pipeline["matched_case_code"],
            "matchedCaseTitle": pipeline["matched_case_title"],
            "category": category,
            "response": pipeline["final_reply"],
            "guardrailStatus": pipeline["guardrail_status"],
            "guardrailNote": pipeline["guardrail_note"],
            "escalationTriggered": pipeline["escalation_triggered"],
            "latencySec": pipeline["latency_sec"],
            "verificationStatus": pipeline["verification_status"],
            "selfCorrected": pipeline["self_corrected"],
            "verificationIssues": pipeline["verification_issues"],
            "toolCalls": pipeline["tool_calls"],
        }


idempotency_store = IdempotencyStore()
chat_cost_guard = ChatCostGuard()
debounce_coalescer = DebounceCoalescer()
conversation_locks = _ConversationLockManager()
orchestrator = MessageOrchestrator()


async def clear_runtime_state() -> None:
    """Reset runtime state across PII vault, idempotency, rate limiter, debounce, and locks."""
    await pii_vault.clear_all()
    await idempotency_store.clear_all()
    await chat_cost_guard.clear_all()
    await debounce_coalescer.clear_all()
    conversation_locks.clear_all()
