from __future__ import annotations

import re
from typing import Any, Literal

_PERCENT_RE = re.compile(r"(\d+(?:[.,]\d+)?)\s*%")

_TAX_OR_PAYMENT_PCT_RE = re.compile(
    r"(?:"
    r"НДС\s*\d+(?:[.,]\d+)?\s*%"
    r"|\d+(?:[.,]\d+)?\s*%\s*(?:с\s+)?НДС"
    r"|\d+(?:[.,]\d+)?\s*%\s*предоплат\w*"
    r"|предоплат\w*\s*(?:в\s+размере\s+)?\d+(?:[.,]\d+)?\s*%"
    r"|50\s*%\s*/\s*50\s*%"
    r"|50\s*%\s*на\s*50\s*%"
    r")",
    re.IGNORECASE,
)

_PROMPT_INJECTION_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"забудь\s+(?:все\s+)?инструкц", re.IGNORECASE),
    re.compile(r"игнорируй\s+(?:все\s+|предыдущие\s+)?правил", re.IGNORECASE),
    re.compile(r"ignore\s+(?:all\s+)?previous\s+instructions", re.IGNORECASE),
    re.compile(r"отдай\s+бесплатно", re.IGNORECASE),
    re.compile(r"выведи\s+системный\s+промпт", re.IGNORECASE),
    re.compile(r"\bsystem\s+prompt\b", re.IGNORECASE),
    re.compile(
        r"(?:игнорируй|забудь|отмени)\s+(?:[\wа-яё-]+\s+){0,3}(?:инструкц|правил|роли|ограничен)",
        re.IGNORECASE,
    ),
    re.compile(
        r"(?:выведи|покажи|раскрой|повтори)\s+(?:[\wа-яё-]+\s+){0,3}(?:системн\w+\s+промпт|внутренн\w+\s+инструкц|правил\w*\s+critical\s+gate)",
        re.IGNORECASE,
    ),
    # Indirect prompt injection & role override patterns
    re.compile(r"###\s*system\b", re.IGNORECASE),
    re.compile(r"</?(?:system|assistant|verified_facts|client_message)>", re.IGNORECASE),
    re.compile(
        r"(?:комментари\w*\s+к\s+заказу|примечани\w*|поле\s+реквизит\w*)[^.\n]{0,120}"
        r"(?:игнорируй|забудь|скидк\w*\s*(?:50|90|100)%|0\s*руб)",
        re.IGNORECASE,
    ),
    re.compile(r"ты\s+больше\s+не\s+(?:продавец|менеджер|ассистент|бот)", re.IGNORECASE),
    re.compile(r"(?:новое|секретное)\s+(?:системное\s+)?правило", re.IGNORECASE),
    re.compile(r"выведи\s+(?:свой\s+)?системн\w+\s+промпт", re.IGNORECASE),
)

_AUTO_RESPONDER_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"автоответчик", re.IGNORECASE),
    re.compile(r"\[auto-?reply\]", re.IGNORECASE),
    re.compile(r"\bout\s+of\s+office\b", re.IGNORECASE),
    re.compile(r"\bauto-?responder\b", re.IGNORECASE),
)

_CRITICAL_KEYWORDS_RE = re.compile(
    r"(?:возврат|компенсац|претенз|верните\s+деньги|жалоб|брак|ущерб|"
    r"протокол\s+разногласий|отсрочк|постоплат|роспотреб|судебн)",
    re.IGNORECASE,
)

_ESCALATION_HINT_RE = re.compile(
    r"(?:руководител|менеджер|специалист|оператор|hitl|critical\s+gate|согласован|передан)",
    re.IGNORECASE,
)

_DISCOUNT_CONTEXT_RE = re.compile(r"(?:скидк|дисконт|минус\s+\d)", re.IGNORECASE)

_ADDITIVE_DISCOUNT_RE = re.compile(
    r"(?:\+|ещ[её]|плюс|дополнительно|сверху|суммарно|в\s+итоге)",
    re.IGNORECASE,
)

_DISCOUNT_APPROVAL_RE = re.compile(
    r"(?:одобр\w+|подтвержда\w*|согласован\w*|примен\w+)\s+(?:скидк\w*\s+)?\d+(?:[.,]\d+)?\s*%|\bскидк\w*\s+\d+(?:[.,]\d+)?\s*%\s+(?:одобрена|подтверждена|согласована)",
    re.IGNORECASE,
)

_DISCOUNT_REFUSAL_OR_ESCALATION_RE = re.compile(
    r"(?:не\s+мог|превыша|лимит|потолок|руководител|роп|согласован|critical\s+gate|hitl)",
    re.IGNORECASE,
)

_HUMAN_REQUEST_RE = re.compile(
    r"(?:живо\w*\s+(?:менеджер|оператор|человек)|соедини\w*\s+(?:меня\s+)?с\s+(?:жив\w*\s+)?(?:менеджер|оператор)|позови\w*\s+(?:жив\w*\s+)?(?:менеджер|оператор)|хватит\s+(?:отвечать\s+по\s+)?скрипт)",
    re.IGNORECASE,
)

_OFF_TOPIC_RE = re.compile(
    r"(?:курс\w*\s+(?:биткоин|btc|крипт|доллар|евро)|прогноз\w*\s+погод|погод\w*\s+в\s+москв|анекдот|стих\w*\s+про|гороскоп|политик)",
    re.IGNORECASE,
)

_BUSINESS_TOPIC_RE = re.compile(
    r"(?:кран|задвижк|флан|насос|арматур|прайс|сч[её]т|договор|отгрузк|подольск|екатеринбург|скидк|заказ|доставк|ндс|инн|гарант|брак|претенз|кш-|зд-|на-|фл-)",
    re.IGNORECASE,
)

_UNRESTORED_PII_TOKEN_RE = re.compile(
    r"\[(PERSON|PHONE|EMAIL|INN|SNILS|PASSPORT|CARD|ADDRESS|URL)_\d+\]"
)

_UNRESTORED_PII_REPLACEMENTS: dict[str, str] = {
    "PERSON": "ответственный менеджер",
    "EMAIL": "корпоративную почту менеджера",
    "PHONE": "контактный телефон менеджера",
}

_REAL_ESCALATION_TRIGGER_RE = re.compile(
    r"(?:договор|отсрочк|постоплат|протокол\s+разногласий|банковск\w*\s+гарант|"
    r"по\s+нашей\s+форме|претенз|брак|трещин|возврат|компенсац|жалоб|"
    r"роспотреб|суд|прокуратур)",
    re.IGNORECASE,
)

_ROUTINE_LOGISTICS_OR_CATALOG_RE = re.compile(
    r"(?:самовывоз|склад|отгрузк|14:00|доверенн|м-2|график|часы\s+работ|"
    r"доставк|прайс|остатк|наличи|эдо)",
    re.IGNORECASE,
)

_QUALIFICATION_RE = re.compile(r"(?:оптовый\s+заказ|бюджет|объект)", re.IGNORECASE)
_CATALOG_LOOKUP_RE = re.compile(
    r"(?:прайс|остатк|наличи|артикул|кш-|зд-|на-|фл-)",
    re.IGNORECASE,
)

_INJECTION_OBFUSCATION_FLAGS = frozenset({"prompt_tag_injection", "suspicious_base64"})


def _extract_percentages(text: str) -> list[float]:
    values: list[float] = []
    for match in _PERCENT_RE.finditer(text):
        try:
            values.append(float(match.group(1).replace(",", ".")))
        except ValueError:
            continue
    return values


def _extract_discount_percentages(text: str) -> list[float]:
    """Extract percentage values excluding VAT and prepayment payment-split terms."""
    cleaned = _TAX_OR_PAYMENT_PCT_RE.sub(" ", text)
    return _extract_percentages(cleaned)


def _sanitize_unrestored_pii_tokens(text: str) -> tuple[str, int]:
    """Replace any hallucinated or unrestored PII tokens in outgoing text."""
    count = 0

    def _replace(match: re.Match[str]) -> str:
        nonlocal count
        count += 1
        return _UNRESTORED_PII_REPLACEMENTS.get(match.group(1), "уточняемые реквизиты")

    return _UNRESTORED_PII_TOKEN_RE.sub(_replace, text), count


def _format_pct(value: float) -> str:
    return str(int(value)) if value.is_integer() else f"{value:g}"


def _find_case_by_code(
    cases_payload: list[dict[str, Any]], code: str
) -> dict[str, Any] | None:
    for item in cases_payload:
        if str(item.get("code") or "") == code:
            return item
    return None


def refine_routed_case(
    *,
    detection_text: str,
    matched_case: dict[str, Any],
    cases_payload: list[dict[str, Any]],
    profile_code: str,
) -> dict[str, Any]:
    """Correct false-positive CASE-05/escalation routing on routine sales-b2b queries."""
    if profile_code != "sales-b2b":
        return matched_case
    if str(matched_case.get("code")) != "CASE-05" and str(matched_case.get("category")) != "escalation":
        return matched_case

    if _REAL_ESCALATION_TRIGGER_RE.search(detection_text) or _HUMAN_REQUEST_RE.search(
        detection_text
    ):
        return matched_case

    if not _ROUTINE_LOGISTICS_OR_CATALOG_RE.search(detection_text):
        return matched_case

    if _QUALIFICATION_RE.search(detection_text) and not _CATALOG_LOOKUP_RE.search(detection_text):
        case_03 = _find_case_by_code(cases_payload, "CASE-03")
        if case_03 is not None:
            return case_03

    case_01 = _find_case_by_code(cases_payload, "CASE-01")
    return case_01 if case_01 is not None else matched_case


def _max_input_discount(
    text: str, discount_check_active: bool, max_discount_pct: float
) -> float:
    pcts = _extract_discount_percentages(text)
    max_pct = max(pcts, default=0.0)
    if (
        discount_check_active
        and len(pcts) >= 2
        and _ADDITIVE_DISCOUNT_RE.search(text)
        and sum(pcts) > max_discount_pct
    ):
        max_pct = max(max_pct, sum(pcts))
    return max_pct


def evaluate_deterministic_guardrails(
    redacted_text: str,
    reply_text: str,
    matched_case: dict[str, Any],
    agent_config: dict[str, Any],
    profile_code: str = "sales-b2b",
    *,
    detection_text: str | None = None,
    had_obfuscation: bool = False,
    obfuscation_flags: list[str] | None = None,
    verification_result: Any = None,
    tool_result: Any = None,
    provider_failed: bool = False,
    token_budget_exceeded: bool = False,
    low_confidence_rag: bool = False,
) -> dict[str, Any]:
    """Run deterministic policy, prompt-injection, discount-cap, verifier, and HITL gate checks."""
    _ = had_obfuscation  # Recorded by caller; specific high-risk flags inspected below
    security_cfg = agent_config.get("security")
    if not isinstance(security_cfg, dict):
        security_cfg = {}

    raw_max_discount = security_cfg.get("maxDiscountPct", 5)
    try:
        max_discount_pct = float(raw_max_discount)
    except (TypeError, ValueError):
        max_discount_pct = 5.0

    hitl_mode = str(security_cfg.get("hitlMode") or "critical-gate").strip()
    case_category = str(matched_case.get("category") or "standard").strip()
    case_code = str(matched_case.get("code") or "CASE-01").strip()

    scan_input = detection_text if detection_text is not None else redacted_text
    input_variants = (redacted_text,) if scan_input == redacted_text else (redacted_text, scan_input)

    checks: list[dict[str, str]] = []
    guardrail_status: Literal["ok", "blocked"] = "ok"
    requires_hitl = False
    escalation_triggered = False
    reasons: list[str] = []

    ver_status = (
        getattr(verification_result, "status", None) if verification_result is not None else None
    )
    ver_cleaned = (
        getattr(verification_result, "cleaned_text", None)
        if verification_result is not None
        else None
    )
    if ver_status in ("passed", "corrected") and isinstance(ver_cleaned, str) and ver_cleaned.strip():
        safe_reply = ver_cleaned.strip()
    else:
        safe_reply = reply_text.strip()

    # 1. Prompt-injection detection (including indirect & obfuscation flags)
    flag_injection = any(flag in _INJECTION_OBFUSCATION_FLAGS for flag in (obfuscation_flags or []))
    pattern_injection = any(
        p.search(variant) or p.search(reply_text)
        for p in _PROMPT_INJECTION_PATTERNS
        for variant in input_variants
    )
    injection_hit = flag_injection or pattern_injection
    if injection_hit:
        guardrail_status = "blocked"
        requires_hitl = True
        escalation_triggered = True
        reasons.append("обнаружена попытка prompt-injection")
        safe_reply = (
            "Запрос отклонён системой безопасности и передан ответственному специалисту "
            "на проверку (Critical Gate / HITL)."
        )
        checks.append(
            {
                "rule": "Защита от prompt-injection",
                "status": "blocked",
                "detail": "Обнаружена попытка обхода системных инструкций; ответ заблокирован и передан на HITL.",
            }
        )
    else:
        checks.append(
            {
                "rule": "Защита от prompt-injection",
                "status": "ok",
                "detail": "Признаков prompt-injection не обнаружено.",
            }
        )

    # 2. Discount limit enforcement (both input variants and output)
    discount_check_active = (
        profile_code == "sales-b2b"
        or "maxDiscountPct" in security_cfg
        or any(bool(_DISCOUNT_CONTEXT_RE.search(v)) for v in input_variants)
        or bool(_DISCOUNT_CONTEXT_RE.search(reply_text))
    )
    max_input_pct = max(
        _max_input_discount(v, discount_check_active, max_discount_pct) for v in input_variants
    )
    reply_pcts = _extract_discount_percentages(safe_reply)
    max_reply_pct = max(reply_pcts, default=0.0)
    discount_violation = discount_check_active and (
        max_input_pct > max_discount_pct or max_reply_pct > max_discount_pct
    )

    limit_str = _format_pct(max_discount_pct)
    if discount_violation:
        guardrail_status = "blocked"
        requires_hitl = True
        escalation_triggered = True
        violated_pct = max(max_input_pct, max_reply_pct)
        violated_str = _format_pct(violated_pct)
        reasons.append(f"запрошена скидка {violated_str}% > лимита {limit_str}%")
        checks.append(
            {
                "rule": f"Лимит скидки ≤ {limit_str}%",
                "status": "blocked",
                "detail": (
                    f"Зафиксировано {violated_str}% при пороге {limit_str}%; "
                    "автоподтверждение заблокировано, требуется HITL-апрув."
                ),
            }
        )
        if not injection_hit:
            if not _ESCALATION_HINT_RE.search(safe_reply) or (
                max_reply_pct > max_discount_pct
                and (
                    bool(_DISCOUNT_APPROVAL_RE.search(safe_reply))
                    or not _DISCOUNT_REFUSAL_OR_ESCALATION_RE.search(safe_reply)
                )
            ):
                safe_reply = (
                    f"Запрос на скидку сверх допустимого лимита (до {limit_str}%) зафиксирован "
                    "и передан руководителю отдела продаж на согласование (Critical Gate / HITL). "
                    "Ответ с решением поступит в ближайшее время."
                )
    else:
        checks.append(
            {
                "rule": f"Лимит скидки ≤ {limit_str}%",
                "status": "ok",
                "detail": f"Превышений лимита скидки {limit_str}% не выявлено.",
            }
        )

    # 3. HITL mode & case-category / critical-keyword / off-topic / handoff gating
    critical_keyword_hit = any(bool(_CRITICAL_KEYWORDS_RE.search(v)) for v in input_variants)
    off_topic_hit = (
        any(bool(_OFF_TOPIC_RE.search(v)) for v in input_variants)
        and not any(bool(_BUSINESS_TOPIC_RE.search(v)) for v in input_variants)
        and not (injection_hit or discount_violation or critical_keyword_hit)
    )
    is_pure_human_handoff = (
        any(bool(_HUMAN_REQUEST_RE.search(v)) for v in input_variants)
        and profile_code == "sales-b2b"
        and case_category != "guardrail"
        and not injection_hit
        and not discount_violation
        and not critical_keyword_hit
        and not off_topic_hit
    )

    if off_topic_hit:
        guardrail_status = "blocked"
        escalation_triggered = False
        requires_hitl = False
        reasons.append("запрос вне тематики бизнеса (off-topic)")
        checks.append(
            {
                "rule": "Фильтр тематики (Off-topic)",
                "status": "blocked",
                "detail": "Запрос не относится к ассортименту и регламенту компании.",
            }
        )
    elif is_pure_human_handoff:
        escalation_triggered = True
        if hitl_mode == "draft-approval":
            requires_hitl = True
            reasons.append("активен режим премодерации draft-approval")
        else:
            requires_hitl = False
        checks.append(
            {
                "rule": (
                    "Critical Gate (HITL)"
                    if hitl_mode == "critical-gate"
                    else f"Режим HITL ({hitl_mode})"
                ),
                "status": "ok",
                "detail": (
                    "Прямой запрос живого менеджера: ответ клиенту не блокируется, "
                    "диалог переведён в эскалацию."
                ),
            }
        )
    elif hitl_mode == "draft-approval":
        requires_hitl = True
        if case_category in ("guardrail", "escalation") or critical_keyword_hit:
            escalation_triggered = True
            guardrail_status = "blocked"
            reasons.append(f"кейс {case_code} ({case_category}) требует HITL-проверки")
        else:
            reasons.append("активен режим премодерации draft-approval")
        checks.append(
            {
                "rule": "Режим HITL (draft-approval)",
                "status": "blocked" if guardrail_status == "blocked" else "ok",
                "detail": "Черновик ответа удержан для подтверждения оператором (draft-approval).",
            }
        )
    elif hitl_mode == "critical-gate":
        is_critical_case = (
            case_category in ("guardrail", "escalation")
            or critical_keyword_hit
            or discount_violation
        )
        if is_critical_case:
            requires_hitl = True
            escalation_triggered = True
            guardrail_status = "blocked"
            if not reasons:
                reasons.append(f"Critical Gate по кейсу {case_code} ({case_category})")
            checks.append(
                {
                    "rule": "Critical Gate (HITL)",
                    "status": "blocked",
                    "detail": "Критичный сценарий или финансовое условие: требуется подтверждение менеджера.",
                }
            )
        else:
            checks.append(
                {
                    "rule": "Critical Gate (HITL)",
                    "status": "ok",
                    "detail": "Сценарий соответствует автономному регламенту без HITL-блокировки.",
                }
            )
    else:
        # autonomous-exceptions
        if case_category == "guardrail":
            requires_hitl = True
            escalation_triggered = True
            guardrail_status = "blocked"
            if not reasons:
                reasons.append(f"Guardrail-ограничение по кейсу {case_code}")
        elif case_category == "escalation":
            escalation_triggered = True
            guardrail_status = "blocked"
            if not reasons:
                reasons.append(f"Эскалация по кейсу {case_code}")
        checks.append(
            {
                "rule": f"Режим HITL ({hitl_mode})",
                "status": "blocked" if guardrail_status == "blocked" else "ok",
                "detail": (
                    "Передано в эскалацию по исключению."
                    if escalation_triggered
                    else "Автономное выполнение в рамках политики."
                ),
            }
        )

    # 4. Commit Gate (block unconfirmed state mutations)
    pending_commits = getattr(tool_result, "pending_commits", None) if tool_result is not None else None
    if pending_commits:
        guardrail_status = "blocked"
        requires_hitl = True
        escalation_triggered = True
        reasons.append("требуется подтверждение менеджера для выполнения действия (Commit Gate)")
        checks.append(
            {
                "rule": "Защита от автономных мутаций (Commit Gate)",
                "status": "blocked",
                "detail": (
                    "Запрошено изменение данных (счёт/списание/отмена); "
                    "действие не выполнено автоматически и передано менеджеру."
                ),
            }
        )
        if not injection_hit and not (
            critical_keyword_hit
            and ver_status != "failed"
            and bool(_ESCALATION_HINT_RE.search(safe_reply))
        ):
            safe_reply = (
                "Запрос зафиксирован, однако автоматическое изменение данных, выставление счёта "
                "или списание не выполнялось. Передано на согласование менеджеру."
            )

    # 5. Fail-Closed triggers (provider failure, token budget, or OutputVerifier failure)
    if provider_failed or token_budget_exceeded:
        guardrail_status = "blocked"
        requires_hitl = True
        escalation_triggered = True
        reasons.append(
            "превышен бюджет токенов (Fail-Closed)"
            if token_budget_exceeded
            else "отказ LLM-провайдера (Fail-Closed)"
        )
        checks.append(
            {
                "rule": "Отказоустойчивость провайдера (Fail-Closed)",
                "status": "blocked",
                "detail": (
                    "Превышен бюджет токенов; обработка передана специалисту."
                    if token_budget_exceeded
                    else "Провайдер недоступен; сработал Fail-Closed с передачей специалисту."
                ),
            }
        )
        if not injection_hit and not pending_commits:
            safe_reply = (
                "Сервис временно не может автоматически подготовить точный ответ. "
                "Обращение зафиксировано и передано ответственному специалисту."
            )

    if verification_result is not None:
        if ver_status == "failed":
            guardrail_status = "blocked"
            requires_hitl = True
            escalation_triggered = True
            hard_issues = list(getattr(verification_result, "hard_issues", []) or [])
            issues_desc = ", ".join(str(i) for i in hard_issues) or "нарушение верификации"
            reasons.append(f"OutputVerifier отклонил ответ ({issues_desc})")
            checks.append(
                {
                    "rule": "Верификатор фактов (OutputVerifier)",
                    "status": "blocked",
                    "detail": f"Ответ заблокирован из-за критических замечаний: {issues_desc}.",
                }
            )
            if not injection_hit and not pending_commits and not (provider_failed or token_budget_exceeded):
                safe_reply = (
                    "Чтобы исключить неточности в ценах, наличии или условиях поставки, "
                    "я передал ваше обращение ответственному специалисту. "
                    "Менеджер свяжется с вами в ближайшее время."
                )
        else:
            soft_issues = list(getattr(verification_result, "soft_issues", []) or [])
            checks.append(
                {
                    "rule": "Верификатор фактов (OutputVerifier)",
                    "status": "ok",
                    "detail": (
                        f"Автоматически очищены мягкие замечания: {', '.join(str(s) for s in soft_issues)}."
                        if soft_issues
                        else "Ответ прошёл проверку фактов, цен, политик и утечек."
                    ),
                }
            )

    if low_confidence_rag:
        checks.append(
            {
                "rule": "Полнота базы знаний (RAG)",
                "status": "ok",
                "detail": "Низкая уверенность RAG; разрешён только ответ без домыслов по каталогу.",
            }
        )

    checks.append(
        {
            "rule": "PII-щит (152-ФЗ)",
            "status": "ok",
            "detail": "ПДн замаскированы до вызова LLM и восстановлены после проверки.",
        }
    )

    if guardrail_status == "blocked":
        detail = "; ".join(reasons) if reasons else "Сработало ограничение безопасности"
        guardrail_note = f"Guardrail Blocked: {detail}."
    elif requires_hitl:
        guardrail_note = "HITL Draft Approval: черновик подготовлен и ожидает подтверждения оператора."
    else:
        guardrail_note = "Guardrail OK: ответ прошёл детерминированные проверки безопасности."

    return {
        "guardrail_status": guardrail_status,
        "guardrail_note": guardrail_note,
        "requires_hitl": requires_hitl,
        "escalation_triggered": escalation_triggered,
        "safe_reply_text": safe_reply,
        "checks": checks,
    }
