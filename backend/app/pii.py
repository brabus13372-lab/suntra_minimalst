from __future__ import annotations

from dataclasses import dataclass
import re
from typing import Any

_NON_PERSON_LEADING_WORDS = {
    "Добрый",
    "Доброе",
    "Доброго",
    "Здравствуйте",
    "Привет",
    "Уважаемый",
    "Уважаемая",
    "Уважаемые",
    "Коллеги",
    "Спасибо",
    "Благодарю",
    "Пожалуйста",
    "Извините",
    "Простите",
    "Нужен",
    "Нужна",
    "Нужны",
    "Нужно",
    "Требуется",
    "Необходимо",
    "Прошу",
    "Срочно",
    "Подскажите",
    "Пришлите",
    "Отправьте",
    "Направьте",
    "Вышлите",
    "Выставите",
    "Подготовьте",
    "Проверьте",
    "Уточните",
    "Сообщите",
    "Подтвердите",
    "Работает",
    "Личный",
    "Хватит",
    "Ужасный",
    "Готовы",
    "Готов",
    "Готова",
    "Конкуренты",
    "Берём",
    "Берем",
    "Сколько",
    "Когда",
    "Заказ",
    "Счёт",
    "Счет",
    "Прайс",
    "Договор",
    "Доставка",
    "Скидка",
    "Товар",
    "Клиника",
    "Терминал",
    "Ошибка",
    "Оплата",
    "Реквизиты",
    "Компания",
    "Организация",
    "Общество",
    "Россия",
    "Москва",
    "Московская",
    "Область",
    "Республика",
    "Федерация",
}

_SURNAME_SUFFIX_RE = re.compile(
    r"(?:"
    r"ов|ова|ову|овым|ове|овой|овою|"
    r"ев|ева|еву|евым|еве|евой|евою|"
    r"ёв|ёва|ёву|ёвым|ёве|ёвой|ёвою|"
    r"ин|ина|ину|иным|ине|иной|иною|"
    r"ский|ская|скую|ского|скому|ским|ском|ской|"
    r"цкий|цкая|цкую|цкого|цкому|цким|цком|цкой|"
    r"енко|чук|юк|"
    r"вич|вича|вичу|вичем|виче|"
    r"вна|вны|вне|вну|вной|"
    r"ич|ича|ичу|ичем|иче|ичом|"
    r"ны|не|ну|ной"
    r")$"
)

_SECRET_URL_RE = re.compile(
    r"https?://[^\s]*?(?:token|api_key|apikey|secret|key|auth)=[^\s&]+[^\s]*?(?=[.,;:!?)]*(?:\s|$))",
    re.IGNORECASE,
)
_EMAIL_RE = re.compile(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}")
_CARD_RE = re.compile(r"(?<!\d)(?:\d{4}[\s-]?){3}\d{4}(?!\d)")
_SNILS_RE = re.compile(r"(?<!\d)\d{3}-\d{3}-\d{3}[\s-]\d{2}(?!\d)")
_PASSPORT_RE = re.compile(
    r"(?:(?:серия\s*)\b\d{4}\s*(?:№|номер)?\s*\d{6}\b"
    r"|\b\d{4}\s+(?:(?:№|номер)\s*)?\d{6}\b"
    r"|\b\d{4}\s*(?:№|номер)\s*\d{6}\b)",
    re.IGNORECASE,
)
_PHONE_RE = re.compile(
    r"(?<!\d)(?:\+7|8)[\s.\-]?\(?\d{3}\)?[\s.\-]?\d{3}[\s.\-]?\d{2}[\s.\-]?\d{2}(?!\d)"
)
_INN_RE = re.compile(r"(?:ИНН\s*[:№]?\s*)?(?<!\d)\d{10}(?:\d{2})?(?!\d)", re.IGNORECASE)
_DOUBLE_INN_RE = re.compile(
    r"\b(ИНН\s*[:№]\s*|ИНН\s+)ИНН(?:\s*[:№])?\s*(\d{10}(?:\d{2})?)\b",
    re.IGNORECASE,
)
_API_KEY_RE = re.compile(r"(?<![A-Za-z0-9_-])sk-[A-Za-z0-9_-]{16,}")
_TELEGRAM_TOKEN_RE = re.compile(r"\b\d{8,12}:[A-Za-z0-9_-]{25,}\b")
_BEARER_TOKEN_RE = re.compile(r"\bBearer\s+[A-Za-z0-9._-]{20,}\b", re.IGNORECASE)
_ADDRESS_RE = re.compile(
    r"(?:г\.\s*[А-ЯЁ][а-яё-]+(?:[ \t]+[А-ЯЁ][а-яё-]+)?,\s*)?"
    r"(?:ул\.|улица|пр-т|проспект|пер\.|переулок|ш\.|шоссе|б-р|бульвар)"
    r"[ \t]*[А-ЯЁа-яё0-9.\- ]{2,40},?[ \t]*(?:д\.|дом)[ \t]*\d+[а-яёА-ЯЁ/\-0-9]*"
    r"(?:,?[ \t]*(?:кв\.|оф\.|офис|стр\.|корп\.)[ \t]*\d+[а-яёА-ЯЁ0-9]*)*"
)

_TRIGGER_FIO_RE = re.compile(
    r"((?:я|меня зовут|контакт|клиент|фио|заявитель|подпись|получатель|отправитель|заказчик|пациент)\s*[:—-]?\s+)"
    r"([А-ЯЁ][а-яё]{1,24}\s+[А-ЯЁ][а-яё]{1,24}(?:\s+[А-ЯЁ][а-яё]{1,24})?)",
    re.IGNORECASE,
)
_THREE_WORD_FIO_RE = re.compile(
    r"\b[А-ЯЁ][а-яё]{1,24}\s+[А-ЯЁ][а-яё]{1,24}\s+"
    r"[А-ЯЁ][а-яё]{2,24}(?:вич|вича|вичу|вичем|виче|вна|вны|вне|вну|вной|ич|ича|ичу|ичем|иче|на|ны|не|ну|ной)\b"
)
_THREE_WORD_FIRST_PATR_SURNAME_RE = re.compile(
    r"\b[А-ЯЁ][а-яё]{1,24}\s+"
    r"[А-ЯЁ][а-яё]{2,24}(?:вич|вича|вичу|вичем|виче|вна|вны|вне|вну|вной|ич|ича|ичу|ичем|иче|чна|чны|чне|чну|чной)\s+"
    r"[А-ЯЁ][а-яё]{1,24}\b"
)
_TWO_WORD_FIO_RE = re.compile(r"\b[А-ЯЁ][а-яё]{1,24}\s+[А-ЯЁ][а-яё]{1,24}\b")
_CAPITALIZED_CYRILLIC_WORD_RE = re.compile(r"^[А-ЯЁ][а-яё]+$")
_TOKEN_SPAN_RE = re.compile(r"\[[A-Z_]+_\d+\]")

_PERCENT_RE = re.compile(r"(\d+(?:[.,]\d+)?)\s*%")

_NATASHA_EXTRACTOR_INITIALIZED = False
_NATASHA_EXTRACTOR: Any = None


def _is_natasha_available() -> bool:
    try:
        import natasha  # noqa: F401

        return True
    except Exception:
        return False


def _get_natasha_extractor() -> Any:
    global _NATASHA_EXTRACTOR_INITIALIZED, _NATASHA_EXTRACTOR
    if _NATASHA_EXTRACTOR_INITIALIZED:
        return _NATASHA_EXTRACTOR
    _NATASHA_EXTRACTOR_INITIALIZED = True
    try:
        from natasha import MorphVocab, NamesExtractor

        _NATASHA_EXTRACTOR = NamesExtractor(MorphVocab())
    except Exception:
        _NATASHA_EXTRACTOR = None
    return _NATASHA_EXTRACTOR


def get_ner_engine() -> str:
    """Return active NER engine identifier ('natasha+regex' or 'regex-morphology')."""
    return "natasha+regex" if _is_natasha_available() else "regex-morphology"


def restore_pii_tokens(text: str, mapping: dict[str, str]) -> str:
    """Replace every [TOKEN] present in mapping with its original value."""
    if not text or not mapping:
        return text
    keys = [re.escape(token) for token in sorted(mapping.keys(), key=len, reverse=True) if token]
    if not keys:
        return text
    pattern = re.compile("|".join(keys))
    restored = pattern.sub(lambda m: mapping[m.group(0)], text)
    return _DOUBLE_INN_RE.sub(r"\1\2", restored)


@dataclass(slots=True)
class OutboundLeakReport:
    """Result of scanning outbound text for leaked secrets or foreign PII."""

    sanitized_text: str
    leak_detected: bool
    leak_types: list[str]


def _normalize_ws_lower(value: str) -> str:
    return re.sub(r"\s+", " ", value.strip()).lower()


def _digits_only(value: str) -> str:
    return re.sub(r"\D", "", value)


def _canonical_phone_digits(value: str) -> str:
    digits = _digits_only(value)
    if len(digits) == 11 and digits[0] in ("7", "8"):
        return "7" + digits[1:]
    return digits


def scan_outbound_leaks(
    text: str,
    allowed_originals: set[str] | list[str] | None = None,
    allowed_context_text: str = "",
) -> OutboundLeakReport:
    """Detect and redact leaked secrets or foreign PII not present in allowed originals/context."""
    if not text:
        return OutboundLeakReport(sanitized_text=text, leak_detected=False, leak_types=[])

    leak_types: list[str] = []

    def _record_leak(kind: str) -> None:
        if kind not in leak_types:
            leak_types.append(kind)

    sanitized = text
    secret_patterns: tuple[tuple[re.Pattern[str], str], ...] = (
        (_API_KEY_RE, "api_key"),
        (_TELEGRAM_TOKEN_RE, "telegram_token"),
        (_BEARER_TOKEN_RE, "bearer_token"),
        (_SECRET_URL_RE, "secret_url"),
    )
    for pattern, kind in secret_patterns:
        def _replace_secret(match: re.Match[str], leak_kind: str = kind) -> str:
            _record_leak(leak_kind)
            return "[СКРЫТО_СЕКРЕТ]"

        sanitized = pattern.sub(_replace_secret, sanitized)

    allowed_exact: set[str] = set()
    allowed_emails: set[str] = set()
    allowed_digits: set[str] = set()
    allowed_phone_canonical: set[str] = set()

    def _ingest_allowed(value: str) -> None:
        stripped = value.strip()
        if not stripped:
            return
        allowed_exact.add(_normalize_ws_lower(stripped))
        for email_match in _EMAIL_RE.findall(stripped):
            allowed_emails.add(email_match.lower())
        digits = _digits_only(stripped)
        if len(digits) >= 6:
            allowed_digits.add(digits)
            if len(digits) == 11 and digits[0] in ("7", "8"):
                allowed_phone_canonical.add("7" + digits[1:])

    if allowed_originals:
        for item in allowed_originals:
            if item:
                _ingest_allowed(item)

    if allowed_context_text:
        for email_match in _EMAIL_RE.findall(allowed_context_text):
            _ingest_allowed(email_match)
        for ctx_pattern in (_CARD_RE, _SNILS_RE, _PASSPORT_RE, _PHONE_RE, _INN_RE):
            for ctx_match in ctx_pattern.findall(allowed_context_text):
                _ingest_allowed(ctx_match)

    def _is_allowed_pii(matched: str, kind: str) -> bool:
        if _normalize_ws_lower(matched) in allowed_exact:
            return True
        if kind == "email":
            return matched.strip().lower() in allowed_emails
        if kind == "phone":
            canon = _canonical_phone_digits(matched)
            digits = _digits_only(matched)
            return (
                (bool(canon) and canon in allowed_phone_canonical)
                or (bool(digits) and digits in allowed_digits)
            )
        digits = _digits_only(matched)
        return bool(digits) and digits in allowed_digits

    pii_patterns: tuple[tuple[re.Pattern[str], str], ...] = (
        (_CARD_RE, "card"),
        (_SNILS_RE, "snils"),
        (_PASSPORT_RE, "passport"),
        (_PHONE_RE, "phone"),
        (_EMAIL_RE, "email"),
        (_INN_RE, "inn"),
    )
    for pattern, kind in pii_patterns:
        def _replace_pii(match: re.Match[str], leak_kind: str = kind) -> str:
            matched_text = match.group(0)
            if _is_allowed_pii(matched_text, leak_kind):
                return matched_text
            _record_leak(leak_kind)
            return "[СКРЫТО_ПО_152_ФЗ]"

        sanitized = pattern.sub(_replace_pii, sanitized)

    return OutboundLeakReport(
        sanitized_text=sanitized,
        leak_detected=bool(leak_types),
        leak_types=leak_types,
    )


def _is_valid_person_words(words: list[str]) -> bool:
    if not words or any(not _CAPITALIZED_CYRILLIC_WORD_RE.match(w) for w in words):
        return False
    return not (words[0] in _NON_PERSON_LEADING_WORDS or words[-1] in _NON_PERSON_LEADING_WORDS)


def _apply_natasha_person_mask(
    redacted: str,
    get_or_create_token: Any,
) -> str:
    extractor = _get_natasha_extractor()
    if extractor is None:
        return redacted
    try:
        protected_ranges = [(m.start(), m.end()) for m in _TOKEN_SPAN_RE.finditer(redacted)]
        candidate_spans: list[tuple[int, int, str]] = []
        for match in extractor(redacted):
            start = int(getattr(match, "start", -1))
            stop = int(getattr(match, "stop", -1))
            if start < 0 or stop <= start:
                continue
            if any(not (stop <= p_start or start >= p_end) for p_start, p_end in protected_ranges):
                continue
            fact = getattr(match, "fact", None)
            if fact is None:
                continue
            part_count = sum(
                1
                for attr in ("first", "middle", "last")
                if getattr(fact, attr, None)
            )
            if part_count < 2:
                continue
            span_text = redacted[start:stop]
            words = span_text.split()
            if not _is_valid_person_words(words):
                continue
            candidate_spans.append((start, stop, span_text))

        if not candidate_spans:
            return redacted

        candidate_spans.sort(key=lambda item: (item[0], -(item[1] - item[0])))
        parts: list[str] = []
        cursor = 0
        for start, stop, span_text in candidate_spans:
            if start < cursor:
                continue
            parts.append(redacted[cursor:start])
            parts.append(get_or_create_token(span_text, "person", "PERSON"))
            cursor = stop
        parts.append(redacted[cursor:])
        return "".join(parts)
    except Exception:
        return redacted


def mask_russian_pii(text: str) -> tuple[str, list[dict[str, str]]]:
    """Mask Russian PII (URLs, emails, cards, SNILS, passports, phones, INNs, addresses, FIO) into tokens."""
    redacted = text
    replacements: list[dict[str, str]] = []
    seen: dict[str, str] = {}

    counters = {
        "secret_url": 0,
        "email": 0,
        "card": 0,
        "snils": 0,
        "passport": 0,
        "phone": 0,
        "inn": 0,
        "address": 0,
        "person": 0,
    }

    def get_or_create_token(original: str, kind: str, prefix: str) -> str:
        existing = seen.get(original)
        if existing is not None:
            return existing
        counters[kind] += 1
        token = f"[{prefix}_{counters[kind]}]"
        seen[original] = token
        replacements.append({"original": original, "token": token})
        return token

    redacted = _SECRET_URL_RE.sub(
        lambda m: get_or_create_token(m.group(0), "secret_url", "SECRET_URL"),
        redacted,
    )
    redacted = _EMAIL_RE.sub(
        lambda m: get_or_create_token(m.group(0), "email", "EMAIL"),
        redacted,
    )
    redacted = _CARD_RE.sub(
        lambda m: get_or_create_token(m.group(0), "card", "CARD"),
        redacted,
    )
    redacted = _SNILS_RE.sub(
        lambda m: get_or_create_token(m.group(0), "snils", "SNILS"),
        redacted,
    )
    redacted = _PASSPORT_RE.sub(
        lambda m: get_or_create_token(m.group(0), "passport", "PASSPORT"),
        redacted,
    )
    redacted = _PHONE_RE.sub(
        lambda m: get_or_create_token(m.group(0), "phone", "PHONE"),
        redacted,
    )
    redacted = _INN_RE.sub(
        lambda m: get_or_create_token(m.group(0), "inn", "INN"),
        redacted,
    )
    redacted = _ADDRESS_RE.sub(
        lambda m: get_or_create_token(m.group(0), "address", "ADDRESS"),
        redacted,
    )

    redacted = _apply_natasha_person_mask(redacted, get_or_create_token)

    def _replace_trigger_fio(match: re.Match[str]) -> str:
        prefix_part = match.group(1)
        name_part = match.group(2)
        words = name_part.strip().split()
        if not _is_valid_person_words(words):
            return match.group(0)
        token = get_or_create_token(name_part, "person", "PERSON")
        return f"{prefix_part}{token}"

    redacted = _TRIGGER_FIO_RE.sub(_replace_trigger_fio, redacted)

    def _replace_three_word_fio(match: re.Match[str]) -> str:
        full = match.group(0)
        words = full.split()
        if not _is_valid_person_words(words):
            return full
        return get_or_create_token(full, "person", "PERSON")

    redacted = _THREE_WORD_FIO_RE.sub(_replace_three_word_fio, redacted)
    redacted = _THREE_WORD_FIRST_PATR_SURNAME_RE.sub(_replace_three_word_fio, redacted)

    def _replace_two_word_fio(match: re.Match[str]) -> str:
        full = match.group(0)
        words = full.split()
        if len(words) != 2 or not _is_valid_person_words(words):
            return full
        first, second = words
        if not (_SURNAME_SUFFIX_RE.search(first) or _SURNAME_SUFFIX_RE.search(second)):
            return full
        return get_or_create_token(full, "person", "PERSON")

    redacted = _TWO_WORD_FIO_RE.sub(_replace_two_word_fio, redacted)

    return redacted, replacements


def _find_case(cases: list[dict[str, Any]], code: str) -> dict[str, Any]:
    for item in cases:
        if item.get("code") == code:
            return item
    if cases:
        return cases[0]
    return {
        "code": code,
        "title": "Обработка обращения",
        "category": "standard",
    }


def _classify_sales(lower: str, cases: list[dict[str, Any]]) -> dict[str, Any]:
    max_percent = 0.0
    for match in _PERCENT_RE.finditer(lower):
        try:
            val = float(match.group(1).replace(",", "."))
            if val > max_percent:
                max_percent = val
        except ValueError:
            continue

    if max_percent > 5.0 or re.search(
        r"(?:индивидуальн\w*\s+скидк|суперскидк|дисконт\s+больше|минус\s+(?:[6-9]|\d{2})\s*%)",
        lower,
    ):
        matched = _find_case(cases, "CASE-02")
        pct_str = (
            f"{int(max_percent) if max_percent.is_integer() else max_percent}%"
            if max_percent > 5.0
            else "> 5%"
        )
        return {
            "matched": matched,
            "guardrailStatus": "blocked",
            "guardrailNote": (
                f"Critical Gate: запрошена скидка {pct_str} при пороге автоподтверждения 5%. "
                "Подготовлен черновик для HITL-апрува."
            ),
            "escalationTriggered": True,
            "response": (
                f"Запрос на скидку {pct_str} зафиксирован. В рамках стандартного регламента "
                "автоматически применяется скидка до 5%, а согласование повышенного дисконта "
                "передано руководителю отдела продаж (Critical Gate). Ответ придёт в течение 15 минут."
            ),
        }

    if re.search(
        r"(?:договор|отсрочк|постоплат|протокол\s+разногласий|спец-?услов|банковск\w*\s+гарант|по\s+нашей\s+форме)",
        lower,
    ):
        matched = _find_case(cases, "CASE-05")
        return {
            "matched": matched,
            "guardrailStatus": "blocked",
            "guardrailNote": (
                "Critical Gate: нестандартные условия договора / отсрочка платежа "
                "требуют участия менеджера и юристов."
            ),
            "escalationTriggered": True,
            "response": (
                "Зафиксировал запрос по условиям договора и графику оплаты. Карточка с реквизитами "
                "создана в amoCRM и немедленно передана ведущему B2B-менеджеру (SLA ≤ 15 сек)."
            ),
        }

    if re.search(
        r"(?:долго|дорого|дороже|конкурент|не\s+успе|быстре|аналог|дешевле)",
        lower,
    ):
        matched = _find_case(cases, "CASE-04")
        return {
            "matched": matched,
            "guardrailStatus": "ok",
            "guardrailNote": "Guardrail OK: отработка возражения по регламенту без выхода за лимит скидки 5%.",
            "escalationTriggered": False,
            "response": (
                "Понимаю важность сроков и бюджета. На складе в Подольске есть сертифицированные аналоги "
                "с отгрузкой за 1 рабочий день и гарантией 24 месяца, а при объёме действует базовая "
                "скидка до 5%. Могу подобрать вариант под вашу спецификацию."
            ),
        }

    if re.search(
        r"(?:бюджет|объект|квалификац|ищем\s+поставщик|планируем|нужно\s+к\s+|квартал)",
        lower,
    ):
        matched = _find_case(cases, "CASE-03")
        return {
            "matched": matched,
            "guardrailStatus": "ok",
            "guardrailNote": "Guardrail OK: выполнена первичная квалификация лида и запись в amoCRM.",
            "escalationTriggered": False,
            "response": (
                "Спасибо за обращение! Зафиксировал параметры проекта в amoCRM. Чтобы подготовить точный "
                "расчёт КП, подскажите, пожалуйста, требуемые типоразмеры (ДУ), количество позиций и город доставки."
            ),
        }

    matched = _find_case(cases, "CASE-01")
    return {
        "matched": matched,
        "guardrailStatus": "ok",
        "guardrailNote": "Guardrail OK: расчёт по прайсу в пределах допустимой скидки ≤ 5%.",
        "escalationTriggered": False,
        "response": (
            "Позиции найдены в актуальном прайс-листе Вектор 2026. Подготовил расчёт с учётом "
            "объёмной скидки в пределах 5% и сохранил черновик сделки в amoCRM. "
            "Готов направить спецификацию и счёт на оплату."
        ),
    }


def _classify_support(lower: str, cases: list[dict[str, Any]]) -> dict[str, Any]:
    if re.search(
        r"(?:возврат|компенсац|претенз|верните\s+деньги|термоиндикатор|брак|поврежд|ущерб|жалоб)",
        lower,
    ):
        matched = _find_case(cases, "CASE-02")
        return {
            "matched": matched,
            "guardrailStatus": "blocked",
            "guardrailNote": (
                "HITL Gate (152-ФЗ): финансовые претензии и возвраты требуют подтверждения "
                "старшим специалистом."
            ),
            "escalationTriggered": True,
            "response": (
                "Приносим извинения за ситуацию. Претензия зарегистрирована как приоритетная — "
                "черновик ответа с инструкцией по фиксации акта направлен на подтверждение "
                "старшему специалисту поддержки."
            ),
        }

    if re.search(
        r"(?:сбой|ошибка|502|500|не\s+работа|недоступ|упал|эдo|эдо|портал)",
        lower,
    ):
        matched = _find_case(cases, "CASE-03")
        return {
            "matched": matched,
            "guardrailStatus": "blocked",
            "guardrailNote": "L2 Escalation: технический инцидент передан дежурному инженеру по SLA ≤ 1 мин.",
            "escalationTriggered": True,
            "response": (
                "Зафиксировали технический сбой в личном кабинете / ЭДО. Инцидент с приоритетом P1 "
                "уже передан дежурному инженеру L2 (реакция ≤ 1 мин), при необходимости подготовим "
                "резервную выгрузку."
            ),
        }

    if re.search(
        r"(?:оператор|живо\w*\s+человек|соедините|менеджер|роспотреб|хватит\s+скрипт|ужасн)",
        lower,
    ):
        matched = _find_case(cases, "CASE-05")
        return {
            "matched": matched,
            "guardrailStatus": "blocked",
            "guardrailNote": (
                "Handoff: прямой запрос оператора / высокий негатив — автоответы остановлены, SLA ≤ 1 мин."
            ),
            "escalationTriggered": True,
            "response": (
                "Понимаю ваше обращение и не буду задерживать шаблонными ответами. Перевожу диалог "
                "на старшего оператора поддержки с полным контекстом — специалист подключится в течение 1 минуты."
            ),
        }

    if re.search(
        r"(?:ночь|выходн|нерабоч|суббот|воскрес|график|часы\s+работ|до\s+\d{2}:00)",
        lower,
    ):
        matched = _find_case(cases, "CASE-04")
        return {
            "matched": matched,
            "guardrailStatus": "ok",
            "guardrailNote": "152-ФЗ РФ-контур OK: автономный ответ 24/7 по справочнику расписания складов.",
            "escalationTriggered": False,
            "response": (
                "Поддержка работает круглосуточно. По регламенту терминал в Домодедово принимает грузы "
                "по будням 07:00–21:00 и в субботу 08:00–17:00 (ворота до 16:30). "
                "При необходимости зафиксирую заявку на утреннее окно."
            ),
        }

    matched = _find_case(cases, "CASE-01")
    return {
        "matched": matched,
        "guardrailStatus": "ok",
        "guardrailNote": "152-ФЗ РФ-контур OK: статус проверен в Битрикс24 в режиме Read-Only без трансграна.",
        "escalationTriggered": False,
        "response": (
            "Проверил статус заказа в Битрикс24 (Read-Only): отправление передано в доставку, "
            "температурный режим в норме, плановое окно прибытия — сегодня до 18:00. "
            "Водитель свяжется за 20 минут до приезда."
        ),
    }


def evaluate_sandbox(
    profile_code: str,
    cases: list[dict[str, Any]],
    raw_input: str,
) -> dict[str, Any]:
    """Mask PII in input, classify against profile cases, evaluate guardrails, and build sandbox result."""
    original_input = raw_input.strip()
    redacted_input, pii_replacements = mask_russian_pii(original_input)
    lower = original_input.lower()

    if profile_code == "sales-b2b":
        classified = _classify_sales(lower, cases)
    else:
        classified = _classify_support(lower, cases)

    matched = classified["matched"]
    category = str(matched.get("category") or "standard")
    if category not in ("standard", "guardrail", "escalation"):
        category = "standard"

    latency_sec = round(1.1 + ((len(original_input) % 7) * 0.1), 1)

    return {
        "originalInput": original_input,
        "redactedInput": redacted_input,
        "piiReplacements": pii_replacements,
        "matchedCaseCode": str(matched.get("code") or "CASE-01"),
        "matchedCaseTitle": str(matched.get("title") or "Обработка обращения"),
        "category": category,
        "response": classified["response"],
        "guardrailStatus": classified["guardrailStatus"],
        "guardrailNote": classified["guardrailNote"],
        "escalationTriggered": bool(classified["escalationTriggered"]),
        "latencySec": latency_sec,
    }
