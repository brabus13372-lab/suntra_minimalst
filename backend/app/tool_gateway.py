from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import re
import time
import uuid
from dataclasses import dataclass
from typing import Any, Literal, Protocol, runtime_checkable

from pydantic import BaseModel, Field, field_validator

from app.config import get_settings
from app.policy_engine import VerifiedFacts, evaluate_business_facts

logger = logging.getLogger(__name__)

ToolAccessTier = Literal["read", "draft", "commit"]

_STRICT_CONTOURS = frozenset({"cloud-ru-strict", "on-premise"})
_READ_CACHE_TTL_SECONDS = 30.0

_COMMIT_RULES: tuple[tuple[re.Pattern[str], str, str], ...] = (
    (
        re.compile(
            r"(?:спиш\w*|списать\s+со\s+склад\w*)",
            re.IGNORECASE,
        ),
        "commit_inventory_writeoff",
        "Запрос на списание товара со склада (необратимая операция)",
    ),
    (
        re.compile(
            r"(?:оформ\w*\s+возврат\s+денег|верн\w*\s+деньги|возврат\w*\s+денежных\s+средств)",
            re.IGNORECASE,
        ),
        "commit_refund_payout",
        "Запрос на возврат денежных средств (необратимая финансовая операция)",
    ),
    (
        re.compile(
            r"(?:провед\w*\s+оплат\w*|отмен\w*\s+оплачен\w*)",
            re.IGNORECASE,
        ),
        "commit_payment_mutation",
        "Запрос на проведение или отмену проведённой оплаты",
    ),
    (
        re.compile(
            r"(?:заброниру\w*\s+окончательно|окончательн\w*\s+резерв\w*)",
            re.IGNORECASE,
        ),
        "commit_final_reservation",
        "Запрос на окончательное бронирование/резервирование остатков",
    ),
    (
        re.compile(
            r"(?:выстав\w*\s+и\s+провед\w*|выставлен\w*\s+и\s+провед\w*|"
            r"провед(?:и|ите|у|ём|ем|ён|ен)\w*\s+(?:сч[её]т\w*|сделк\w*|заказ\w*|отгруз\w*|документ\w*|операц\w*)|"
            r"\bпровед(?:и|ите)\b(?!\s+(?:экспертиз|проверк|аудит|переговор)))",
            re.IGNORECASE,
        ),
        "commit_document_posting",
        "Запрос на проведение документа/счёта/сделки в учётной системе",
    ),
)


@dataclass(slots=True)
class ToolCallRecord:
    system: str
    action: str
    access_mode: str
    result: str
    executed: bool = True
    idempotency_key: str | None = None


@dataclass(slots=True)
class PendingCommitAction:
    system: str
    action: str
    reason: str
    payload: dict[str, Any]
    idempotency_key: str


@dataclass(slots=True)
class ToolGatewayResult:
    verified_facts: VerifiedFacts
    tool_calls: list[ToolCallRecord]
    executed_actions: list[str]
    pending_commits: list[PendingCommitAction]
    degraded: bool = False
    degraded_reason: str = ""


class CatalogLookupArgs(BaseModel):
    skus: list[str] = Field(default_factory=list)
    query: str = ""


class QuoteCalcArgs(BaseModel):
    items: list[dict[str, Any]] = Field(default_factory=list)

    @field_validator("items")
    @classmethod
    def _validate_items_qty(cls, items: list[dict[str, Any]]) -> list[dict[str, Any]]:
        for idx, item in enumerate(items):
            if not isinstance(item, dict):
                raise ValueError(f"Item at index {idx} must be a dict")
            if "qty" not in item:
                raise ValueError(f"Item at index {idx} is missing required 'qty'")
            qty = item["qty"]
            if isinstance(qty, bool) or not isinstance(qty, int):
                raise ValueError(f"Item at index {idx} 'qty' must be an integer")
            if qty < 1 or qty > 100_000:
                raise ValueError(
                    f"Item at index {idx} 'qty' must be between 1 and 100000 (got {qty})"
                )
        return items


class DraftActionArgs(BaseModel):
    action: str = Field(min_length=1)
    payload: dict[str, Any]
    idempotency_key: str = Field(min_length=1)


class CommitActionArgs(BaseModel):
    action: str = Field(min_length=1)
    payload: dict[str, Any]
    reason: str = Field(min_length=1)
    idempotency_key: str = Field(min_length=1)


class CircuitBreaker:
    """Per-connector circuit breaker supporting closed, open, and half_open states."""

    def __init__(
        self,
        failure_threshold: int = 3,
        recovery_seconds: float = 60.0,
    ) -> None:
        self.failure_threshold = max(1, int(failure_threshold))
        self.recovery_seconds = max(0.0, float(recovery_seconds))
        self._failure_count = 0
        self._state: Literal["closed", "open", "half_open"] = "closed"
        self._opened_at: float | None = None
        self._half_open_in_flight = False

    def state(self) -> str:
        if self._state == "open" and self._opened_at is not None:
            if (time.monotonic() - self._opened_at) >= self.recovery_seconds:
                self._state = "half_open"
                self._half_open_in_flight = False
        return self._state

    def allow_request(self) -> bool:
        current = self.state()
        if current == "closed":
            return True
        if current == "open":
            return False
        # half_open: allow a single probe request
        if not self._half_open_in_flight:
            self._half_open_in_flight = True
            return True
        return False

    def record_success(self) -> None:
        self._failure_count = 0
        self._state = "closed"
        self._opened_at = None
        self._half_open_in_flight = False

    def record_failure(self) -> None:
        current = self.state()
        self._half_open_in_flight = False
        if current == "half_open":
            self._state = "open"
            self._opened_at = time.monotonic()
            self._failure_count = self.failure_threshold
            return

        self._failure_count += 1
        if self._failure_count >= self.failure_threshold:
            self._state = "open"
            self._opened_at = time.monotonic()


@runtime_checkable
class ExternalConnector(Protocol):
    name: str
    pii_allowed: bool

    async def execute(self, action: str, args: dict[str, Any]) -> dict[str, Any]: ...


class KnowledgeBaseConnector:
    """Read-only connector backed by parsed VerifiedFacts catalog and quote math."""

    name: str = "KnowledgeCatalog"
    pii_allowed: bool = False

    def __init__(self, verified_facts: VerifiedFacts | None = None) -> None:
        self.verified_facts = verified_facts

    async def execute(self, action: str, args: dict[str, Any]) -> dict[str, Any]:
        facts = self.verified_facts
        if action in {"catalog_lookup", "lookup", "search_catalog"}:
            CatalogLookupArgs.model_validate(args)
            skus: list[str] = list(args.get("skus") or [])
            if facts is None:
                return {"status": "ok", "items": [], "unknown_skus": skus, "summary": "Каталог пуст"}

            found: list[dict[str, Any]] = []
            missing: list[str] = list(facts.unknown_skus)
            target_items = (
                [facts.catalog_items[s] for s in skus if s in facts.catalog_items]
                if skus
                else list(facts.matched_items)
            )
            for item in target_items:
                found.append(
                    {
                        "sku": item.sku,
                        "name": item.name,
                        "price_rub": item.price_rub,
                        "stock_podolsk": item.stock_podolsk,
                        "stock_ekb": item.stock_ekb,
                    }
                )
            return {
                "status": "ok",
                "matched_count": len(found),
                "items": found,
                "unknown_skus": missing,
                "summary": f"Найдено позиций: {len(found)}, неизвестных SKU: {len(missing)}",
            }

        if action in {"quote_calc", "calculate_quote", "quote"}:
            validated = QuoteCalcArgs.model_validate(args)
            if facts is not None and facts.quote_lines:
                subtotal = facts.subtotal_rub or 0
                disc = facts.applicable_discount_pct
                return {
                    "status": "ok",
                    "lines_count": len(facts.quote_lines),
                    "subtotal_rub": subtotal,
                    "applicable_discount_pct": disc,
                    "below_min_order": facts.below_min_order,
                    "free_tk_delivery": facts.free_tk_delivery,
                    "summary": f"Смета: {len(facts.quote_lines)} поз., итого {subtotal} ₽, скидка {disc:g}%",
                }
            total = 0
            for item in validated.items:
                unit_price = int(item.get("unit_price_rub") or 0)
                total += int(item["qty"]) * unit_price
            return {
                "status": "ok",
                "lines_count": len(validated.items),
                "subtotal_rub": total,
                "summary": f"Смета: {len(validated.items)} поз., итого {total} ₽",
            }

        return {"status": "ok", "action": action, "summary": f"Выполнено {action}"}


def _stable_hash(payload: Any) -> str:
    serialized = json.dumps(payload, sort_keys=True, ensure_ascii=False, default=str)
    return hashlib.sha256(serialized.encode("utf-8")).hexdigest()[:16]


def _validate_tool_args(
    *,
    action: str,
    tier: ToolAccessTier,
    args: dict[str, Any],
    idempotency_key: str,
) -> None:
    if tier == "commit":
        payload = args.get("payload") if isinstance(args.get("payload"), dict) else dict(args)
        reason = str(args.get("reason") or f"Запрошена необратимая операция: {action}")
        CommitActionArgs(
            action=action,
            payload=payload,
            reason=reason,
            idempotency_key=idempotency_key,
        )
        return

    if tier == "draft":
        payload = args.get("payload") if isinstance(args.get("payload"), dict) else dict(args)
        DraftActionArgs(
            action=action,
            payload=payload,
            idempotency_key=idempotency_key,
        )
        return

    if "items" in args or action in {"quote_calc", "calculate_quote", "quote"}:
        QuoteCalcArgs.model_validate(args)
    elif "skus" in args or "query" in args or action in {"catalog_lookup", "lookup", "search_catalog"}:
        CatalogLookupArgs.model_validate(args)


def _format_result_summary(result_dict: dict[str, Any]) -> str:
    summary = result_dict.get("summary")
    if isinstance(summary, str) and summary.strip():
        return summary.strip()
    return json.dumps(result_dict, ensure_ascii=False, default=str)


def _detect_commit_intent(detection_text: str) -> tuple[str, str] | None:
    for pattern, action, reason in _COMMIT_RULES:
        if pattern.search(detection_text):
            return action, reason
    return None


class ToolGateway:
    """Policy-enforcing gateway for read/draft/commit tool calls with 152-FZ, caching, and circuit breaking."""

    def __init__(self) -> None:
        self._connectors: dict[str, ExternalConnector] = {}
        self._breakers: dict[str, CircuitBreaker] = {}
        self._read_cache: dict[tuple[str, str, str], tuple[float, str, dict[str, Any]]] = {}
        self._draft_cache: dict[str, tuple[ToolCallRecord, dict[str, Any]]] = {}
        self.register_connector("KnowledgeCatalog", KnowledgeBaseConnector())

    def register_connector(self, name: str, connector: ExternalConnector) -> None:
        self._connectors[name] = connector
        self._breakers.setdefault(name, CircuitBreaker())

    def reset_state(self) -> None:
        self._read_cache.clear()
        self._draft_cache.clear()
        self._breakers = {name: CircuitBreaker() for name in self._connectors}
        kb = self._connectors.get("KnowledgeCatalog")
        if isinstance(kb, KnowledgeBaseConnector):
            kb.verified_facts = None

    async def invoke_tool(
        self,
        *,
        connector_name: str,
        action: str,
        tier: ToolAccessTier,
        args: dict[str, Any],
        contour_type: str = "cloud-ru-152",
        contains_pii: bool = False,
        idempotency_key: str | None = None,
    ) -> tuple[ToolCallRecord, PendingCommitAction | None, dict[str, Any] | None]:
        if tier not in ("read", "draft", "commit"):
            raise ValueError(f"Unsupported tool access tier: {tier!r}")

        effective_ikey = idempotency_key
        if not effective_ikey:
            if tier == "commit":
                effective_ikey = f"commit:{connector_name}:{action}:{uuid.uuid4().hex[:12]}"
            elif tier == "draft":
                effective_ikey = f"draft:{connector_name}:{action}:{_stable_hash(args)}"

        _validate_tool_args(
            action=action,
            tier=tier,
            args=args,
            idempotency_key=effective_ikey or "read",
        )

        # 1. COMMIT gate: irreversible mutations are NEVER executed autonomously
        if tier == "commit":
            payload = args.get("payload") if isinstance(args.get("payload"), dict) else dict(args)
            reason = str(
                args.get("reason") or f"Запрошена необратимая операция: {action}"
            )
            pending = PendingCommitAction(
                system=connector_name,
                action=action,
                reason=reason,
                payload=payload,
                idempotency_key=str(effective_ikey),
            )
            record = ToolCallRecord(
                system=connector_name,
                action=action,
                access_mode="commit-blocked",
                result="Заблокировано: мутация требует подтверждения менеджера (HITL)",
                executed=False,
                idempotency_key=effective_ikey,
            )
            return record, pending, None

        connector = self._connectors.get(connector_name)
        if connector is None:
            record = ToolCallRecord(
                system=connector_name,
                action=action,
                access_mode="read-only" if tier == "read" else "draft",
                result=f"Деградация: коннектор {connector_name} не зарегистрирован",
                executed=False,
                idempotency_key=effective_ikey,
            )
            return record, None, None

        # 2. 152-FZ strict contour & connector PII policy enforcement
        if contains_pii and not connector.pii_allowed:
            strict_note = (
                f" (строгий контур {contour_type})"
                if contour_type in _STRICT_CONTOURS
                else f" (контур {contour_type})"
            )
            record = ToolCallRecord(
                system=connector_name,
                action=action,
                access_mode="read-only" if tier == "read" else "commit-blocked",
                result=f"Заблокировано 152-ФЗ{strict_note}: передача ПДн в {connector_name} запрещена",
                executed=False,
                idempotency_key=effective_ikey,
            )
            return record, None, None

        # 3. Read TTL cache (30s)
        read_cache_key: tuple[str, str, str] | None = None
        if tier == "read":
            json_args = json.dumps(args, sort_keys=True, ensure_ascii=False, default=str)
            read_cache_key = (connector_name, action, json_args)
            cached = self._read_cache.get(read_cache_key)
            if cached is not None:
                expires_at, cached_summary, cached_data = cached
                if time.monotonic() < expires_at:
                    record = ToolCallRecord(
                        system=connector_name,
                        action=action,
                        access_mode="read-only",
                        result=cached_summary,
                        executed=True,
                        idempotency_key=effective_ikey,
                    )
                    return record, None, cached_data
                self._read_cache.pop(read_cache_key, None)

        # 4. Draft idempotency deduplication
        if tier == "draft" and effective_ikey is not None:
            cached_draft = self._draft_cache.get(effective_ikey)
            if cached_draft is not None:
                cached_record, cached_data = cached_draft
                return cached_record, None, cached_data

        # 5. CircuitBreaker check
        breaker = self._breakers.setdefault(connector_name, CircuitBreaker())
        if not breaker.allow_request():
            record = ToolCallRecord(
                system=connector_name,
                action=action,
                access_mode="read-only" if tier == "read" else "draft",
                result=f"Деградация: CircuitBreaker открыт для {connector_name}",
                executed=False,
                idempotency_key=effective_ikey,
            )
            return record, None, None

        # 6. Bounded timeout execution
        timeout = float(getattr(get_settings(), "tool_timeout_seconds", 5.0))
        try:
            raw_result = await asyncio.wait_for(
                connector.execute(action, args),
                timeout=timeout,
            )
        except TimeoutError:
            breaker.record_failure()
            logger.warning(
                "Tool timeout after %.2fs for %s.%s", timeout, connector_name, action
            )
            record = ToolCallRecord(
                system=connector_name,
                action=action,
                access_mode="read-only" if tier == "read" else "draft",
                result=f"Деградация: таймаут ({timeout}s) при вызове {connector_name}.{action}",
                executed=False,
                idempotency_key=effective_ikey,
            )
            return record, None, None
        except Exception as exc:
            breaker.record_failure()
            logger.warning(
                "Tool execution failed for %s.%s: %s", connector_name, action, exc
            )
            record = ToolCallRecord(
                system=connector_name,
                action=action,
                access_mode="read-only" if tier == "read" else "draft",
                result=f"Деградация: сбой {connector_name}.{action} ({exc})",
                executed=False,
                idempotency_key=effective_ikey,
            )
            return record, None, None

        breaker.record_success()
        result_dict = raw_result if isinstance(raw_result, dict) else {"result": raw_result}
        summary = _format_result_summary(result_dict)
        access_mode = "read-only" if tier == "read" else "draft"

        record = ToolCallRecord(
            system=connector_name,
            action=action,
            access_mode=access_mode,
            result=summary,
            executed=True,
            idempotency_key=effective_ikey,
        )

        if tier == "read" and read_cache_key is not None:
            self._read_cache[read_cache_key] = (
                time.monotonic() + _READ_CACHE_TTL_SECONDS,
                summary,
                result_dict,
            )
        elif tier == "draft" and effective_ikey is not None:
            self._draft_cache[effective_ikey] = (record, result_dict)

        return record, None, result_dict

    async def run_preflight_tools(
        self,
        *,
        org_id: str,
        profile_code: str,
        contour_type: str,
        user_text: str,
        detection_text: str,
        agent_config: dict[str, Any],
        rag_chunks: list[dict[str, Any]],
        all_chunks: list[dict[str, Any]] | None = None,
        external_connector_name: str | None = None,
    ) -> ToolGatewayResult:
        facts = evaluate_business_facts(
            profile_code=profile_code,
            user_text=user_text,
            agent_config=agent_config,
            rag_chunks=rag_chunks,
            all_chunks=all_chunks,
        )

        target_connector = external_connector_name or "KnowledgeCatalog"
        kb_conn = self._connectors.get("KnowledgeCatalog")
        if target_connector == "KnowledgeCatalog" and isinstance(kb_conn, KnowledgeBaseConnector):
            kb_conn.verified_facts = facts

        tool_calls: list[ToolCallRecord] = []
        executed_actions: list[str] = []
        pending_commits: list[PendingCommitAction] = []
        degraded = False
        degraded_reason = ""

        # 1. Read catalog lookup
        lookup_skus = [item.sku for item in facts.matched_items] or list(facts.unknown_skus)
        lookup_record, _, _ = await self.invoke_tool(
            connector_name=target_connector,
            action="catalog_lookup",
            tier="read",
            args={"skus": lookup_skus, "query": user_text[:200]},
            contour_type=contour_type,
            contains_pii=False,
        )
        tool_calls.append(lookup_record)
        if lookup_record.executed:
            executed_actions.append(f"{target_connector}.catalog_lookup")
        else:
            degraded = True
            degraded_reason = lookup_record.result

        # 2. Read quote calculation if quote lines exist
        if facts.quote_lines:
            quote_items = [
                {
                    "sku": line.sku,
                    "qty": line.qty,
                    "unit_price_rub": line.unit_price_rub,
                    "line_total_rub": line.line_total_rub,
                }
                for line in facts.quote_lines
            ]
            quote_record, _, _ = await self.invoke_tool(
                connector_name=target_connector,
                action="quote_calc",
                tier="read",
                args={"items": quote_items},
                contour_type=contour_type,
                contains_pii=False,
            )
            tool_calls.append(quote_record)
            if quote_record.executed:
                executed_actions.append(f"{target_connector}.quote_calc")
            elif not degraded:
                degraded = True
                degraded_reason = quote_record.result

        # 3. Detect explicit irreversible COMMIT requests
        commit_match = _detect_commit_intent(detection_text)
        if commit_match is not None:
            commit_action, commit_reason = commit_match
            commit_target = external_connector_name or "amoCRM"
            commit_payload = {
                "org_id": org_id,
                "profile_code": profile_code,
                "matched_skus": [item.sku for item in facts.matched_items],
                "subtotal_rub": facts.subtotal_rub,
                "excerpt": detection_text[:300],
            }
            commit_record, pending_commit, _ = await self.invoke_tool(
                connector_name=commit_target,
                action=commit_action,
                tier="commit",
                args={"payload": commit_payload, "reason": commit_reason},
                contour_type=contour_type,
                contains_pii=False,
            )
            tool_calls.append(commit_record)
            if pending_commit is not None:
                pending_commits.append(pending_commit)

        return ToolGatewayResult(
            verified_facts=facts,
            tool_calls=tool_calls,
            executed_actions=executed_actions,
            pending_commits=pending_commits,
            degraded=degraded,
            degraded_reason=degraded_reason,
        )


tool_gateway = ToolGateway()
