from __future__ import annotations

import math
import re
from dataclasses import dataclass, field
from typing import Any

_TABLE_SEP_CELL_RE = re.compile(r"^:?-{2,}:?$")
_PRICE_NUM_RE = re.compile(r"^\s*(\d[\d\s\xa0]*)\s*(?:₽|руб\.?|rub)?\s*$", re.IGNORECASE)
_STOCK_NUM_RE = re.compile(r"^\s*(\d[\d\s\xa0]*)\s*(?:шт\.?|ед\.?|pcs)?\s*$", re.IGNORECASE)
_RUBLE_AMOUNT_RE = re.compile(r"(\d[\d\s\xa0]*)\s*(?:₽|руб\.?|rub)\b", re.IGNORECASE)
_MIN_ORDER_RE = re.compile(
    r"(?:минимальная\s+сумма\s+(?:одного\s+)?заказа[^.\n]*?(\d[\d\s\xa0]+)\s*₽"
    r"|заказы\s+на\s+сумму\s+менее\s+\*{0,2}(\d[\d\s\xa0]+)\s*₽)",
    re.IGNORECASE,
)
_FREE_TK_RE = re.compile(
    r"(?:при\s+сумме\s+заказа\s+\*{0,2}от\s*(\d[\d\s\xa0]+)\s*₽[^.\n]*?бесплатн"
    r"|доставк\w*\s+до\s+терминал\w*[^.\n]*?от\s*\*{0,2}(\d[\d\s\xa0]+)\s*₽[^.\n]*?бесплатн"
    r"|(\d[\d\s\xa0]+)\s*₽[^.\n]*?бесплатн\w*\s+доставк)",
    re.IGNORECASE,
)
_TIER_RANGE_RE = re.compile(
    r"от\s*(\d[\d\s\xa0]*)\s*₽\s*(?:до|по|-|–|—)\s*(\d[\d\s\xa0]*)\s*₽",
    re.IGNORECASE,
)
_TIER_OPEN_RE = re.compile(
    r"(?:от\s*(\d[\d\s\xa0]*)\s*₽\s*(?:и\s*(?:выше|более)|\+)|свыше\s*(\d[\d\s\xa0]*)\s*₽)",
    re.IGNORECASE,
)
_TIER_BELOW_RE = re.compile(r"до\s*(\d[\d\s\xa0]*)\s*₽", re.IGNORECASE)
_PCT_RE = re.compile(r"(\d+(?:[.,]\d+)?)\s*%")

_DU_RE = re.compile(r"(?:ду|dn)\s*[-]?\s*(\d+)\b", re.IGNORECASE)
_BUDGET_RE = re.compile(
    r"(?:на\s+(?:сумму\s+)?|бюджет\w*\s+(?:до\s+|около\s+)?|до\s+)(\d[\d\s\xa0]*)\s*(?:₽|руб\.?|rub)",
    re.IGNORECASE,
)

_SKU_LIKE_RE = re.compile(
    r"(?<![А-Яа-яЁёA-Za-z0-9_+])"
    r"([А-ЯЁA-Z]{1,4}-\d{2,5}(?:-[А-ЯЁA-Z0-9а-яё]+)*)"
    r"(?![А-Яа-яЁёA-Za-z0-9_])"
)
_IGNORED_SKU_PREFIXES = frozenset(
    {
        "CASE",
        "ДУ",
        "DN",
        "РУ",
        "PN",
        "ТР",
        "ТС",
        "ГОСТ",
        "ТОРГ",
        "ФЗ",
        "М",
        "M",
        "ISO",
        "API",
        "UTF",
        "HTTP",
        "HTTPS",
    }
)
_IGNORED_EXACT_CODES = frozenset({"М-2", "M-2", "ТОРГ-2", "ТР", "ТС", "ГОСТ", "30с41нж"})

_TIME_RE = re.compile(r"\b(\d{1,2})[:.](\d{2})\b")
_DISPATCH_TRIGGER_RE = re.compile(
    r"(?:\b\d{1,2}[:.]\d{2}\b|14[:.]00|сегодня|самовывоз|отгруз|доставк|суббот|воскрес|склад|выходн)",
    re.IGNORECASE,
)

# Mask non-quantity numeric expressions before extracting item counts
_MASK_NON_QTY_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"\d[\d\s\xa0]*\s*(?:₽|руб\.?|rub|тыс\.?\s*₽?|млн\.?\s*₽?)", re.IGNORECASE),
    re.compile(r"\d+(?:[.,]\d+)?\s*%"),
    re.compile(r"\b\d{1,2}[:.]\d{2}\b"),
    re.compile(r"(?:ду|dn|ру|pn|гост|case|торг|м)\s*[-]?\s*\d+(?:[./-]\d+)*", re.IGNORECASE),
    re.compile(r"\d+\s*(?:рабоч\w*\s+дн\w*|дн\w*|месяц\w*|мес\.?|лет|год\w*|час\w*)", re.IGNORECASE),
    re.compile(r"(?:44|223|152)\s*-?\s*фз", re.IGNORECASE),
)

_NON_BRAND_LATIN = frozenset(
    {
        "danfoss"[:-1],  # placeholder unused; real exclusions below
        "b2b",
        "crm",
        "amocrm",
        "sla",
        "hitl",
        "api",
        "gost",
        "iso",
        "msk",
        "rus",
        "usd",
        "rub",
        "case",
        "pdf",
        "url",
        "edo",
    }
)
_LATIN_TOKEN_RE = re.compile(r"\b([A-Za-z][A-Za-z0-9]{2,})\b")

_FLANGE_NOUN_RE = re.compile(r"\bфлан(?:ец|ц[ауеы]|ц(?:ев|ам|ами|ах))\b", re.IGNORECASE)

_RU_NOUN_SUFFIXES = (
    "иями",
    "ями",
    "ами",
    "ов",
    "ев",
    "ей",
    "ам",
    "ям",
    "ах",
    "ях",
    "ом",
    "ем",
    "ой",
    "ою",
    "ую",
    "ие",
    "ий",
    "ый",
    "ая",
    "ое",
    "ые",
    "ка",
    "ки",
    "ку",
    "ке",
    "ок",
    "ек",
    "а",
    "я",
    "у",
    "ю",
    "е",
    "и",
    "ы",
    "ь",
)


@dataclass(slots=True)
class CatalogItem:
    sku: str
    name: str
    price_rub: int
    stock_podolsk: int | None
    stock_ekb: int | None
    dispatch_note: str


@dataclass(slots=True)
class QuoteLine:
    sku: str
    name: str
    qty: int
    unit_price_rub: int
    line_total_rub: int
    stock_podolsk: int | None
    stock_ekb: int | None
    dispatch_note: str


@dataclass(slots=True)
class VerifiedFacts:
    profile_code: str
    max_discount_pct: float
    min_order_rub: int
    catalog_items: dict[str, CatalogItem]
    matched_items: list[CatalogItem]
    quote_lines: list[QuoteLine]
    subtotal_rub: int | None
    applicable_discount_pct: float
    below_min_order: bool
    free_tk_delivery: bool | None
    unknown_skus: list[str]
    dispatch_sla_note: str
    allowed_prices_rub: set[int]
    allowed_skus: set[str]
    prompt_block: str


@dataclass(slots=True)
class PolicyPack:
    profile_code: str
    max_discount_pct: float
    min_order_rub: int
    free_tk_delivery_threshold_rub: int | None
    discount_tiers: list[tuple[int, int | None, float]]
    catalog_items: dict[str, CatalogItem]
    import_substitution_hints: dict[str, list[str]] = field(default_factory=dict)
    chunk_ruble_numbers: set[int] = field(default_factory=set)

    @classmethod
    def from_agent_config(
        cls,
        profile_code: str,
        agent_config: dict[str, Any],
        all_chunks: list[dict[str, Any]],
    ) -> PolicyPack:
        security_cfg = agent_config.get("security")
        if not isinstance(security_cfg, dict):
            security_cfg = {}

        raw_max_discount = security_cfg.get("maxDiscountPct", 5.0)
        try:
            max_discount_pct = max(0.0, float(raw_max_discount))
        except (TypeError, ValueError):
            max_discount_pct = 5.0

        combined_text = "\n".join(_extract_chunk_text(ch) for ch in all_chunks if _extract_chunk_text(ch))

        min_order_rub = _resolve_min_order_rub(profile_code, security_cfg, combined_text)
        free_tk_threshold = _parse_free_tk_threshold(security_cfg, combined_text)
        discount_tiers = _parse_discount_tiers(all_chunks, profile_code, max_discount_pct)
        catalog_items = parse_catalog_from_chunks(all_chunks)
        hints = _parse_import_substitution_hints(all_chunks, catalog_items)
        chunk_rub_nums = _extract_ruble_numbers(combined_text)

        return cls(
            profile_code=profile_code,
            max_discount_pct=max_discount_pct,
            min_order_rub=min_order_rub,
            free_tk_delivery_threshold_rub=free_tk_threshold,
            discount_tiers=discount_tiers,
            catalog_items=catalog_items,
            import_substitution_hints=hints,
            chunk_ruble_numbers=chunk_rub_nums,
        )


def _extract_chunk_text(chunk: Any) -> str:
    if isinstance(chunk, str):
        return chunk
    if isinstance(chunk, dict):
        for key in ("chunk_text", "content", "text"):
            val = chunk.get(key)
            if isinstance(val, str) and val.strip():
                return val
    return ""


def _clean_cell(cell: str) -> str:
    cleaned = cell.replace("`", "").replace("**", "").replace("__", "")
    return re.sub(r"\s+", " ", cleaned).strip()


def _parse_int_digits(raw: str) -> int | None:
    digits = re.sub(r"[\s\xa0]", "", raw)
    return int(digits) if digits.isdigit() else None


def _parse_price_rub(cell: str) -> int | None:
    cleaned = _clean_cell(cell)
    if not cleaned or "%" in cleaned:
        return None
    cleaned_no_dec = re.sub(r"[.,]00\b", "", cleaned)
    match = _PRICE_NUM_RE.match(cleaned_no_dec)
    if not match:
        return None
    val = _parse_int_digits(match.group(1))
    return val if (val is not None and val > 0) else None


def _parse_stock(cell: str) -> int | None:
    cleaned = _clean_cell(cell)
    if not cleaned:
        return None
    match = _STOCK_NUM_RE.match(cleaned)
    if not match:
        return None
    return _parse_int_digits(match.group(1))


def _split_markdown_row(line: str) -> list[str]:
    stripped = line.strip()
    if stripped.startswith("|"):
        stripped = stripped[1:]
    if stripped.endswith("|"):
        stripped = stripped[:-1]
    return [part.strip() for part in stripped.split("|")]


def parse_catalog_from_chunks(chunks: list[dict[str, Any]]) -> dict[str, CatalogItem]:
    """Dynamically parse Markdown catalog tables from RAG/knowledge chunks."""
    catalog: dict[str, CatalogItem] = {}

    for chunk in chunks:
        text = _extract_chunk_text(chunk)
        if not text:
            continue
        for raw_line in text.splitlines():
            if raw_line.count("|") < 2:
                continue
            raw_cells = _split_markdown_row(raw_line)
            if len(raw_cells) < 3:
                continue

            cells = [_clean_cell(c) for c in raw_cells]
            if all((not c or _TABLE_SEP_CELL_RE.fullmatch(c)) for c in cells):
                continue

            sku = cells[0]
            name = cells[1]
            if not sku or not name:
                continue

            sku_lower = sku.lower()
            if (
                sku_lower in {"артикул", "sku", "код", "позиция", "товар"}
                or "артикул" in sku_lower
                or "сумма заказа" in sku_lower
                or sku_lower.startswith(("от ", "до ", "свыше "))
                or "%" in sku
                or "₽" in sku
                or len(sku) > 48
            ):
                continue

            price_rub = _parse_price_rub(raw_cells[2])
            if price_rub is None:
                continue

            stock_podolsk: int | None = None
            stock_ekb: int | None = None
            dispatch_note = ""

            if len(cells) >= 6:
                stock_podolsk = _parse_stock(cells[3])
                stock_ekb = _parse_stock(cells[4])
                dispatch_note = " | ".join(c for c in cells[5:] if c)
            elif len(cells) == 5:
                stock_podolsk = _parse_stock(cells[3])
                dispatch_note = cells[4]
            elif len(cells) == 4:
                maybe_stock = _parse_stock(cells[3])
                if maybe_stock is not None:
                    stock_podolsk = maybe_stock
                else:
                    dispatch_note = cells[3]

            catalog[sku] = CatalogItem(
                sku=sku,
                name=name,
                price_rub=price_rub,
                stock_podolsk=stock_podolsk,
                stock_ekb=stock_ekb,
                dispatch_note=dispatch_note,
            )

    return catalog


def _resolve_min_order_rub(
    profile_code: str,
    security_cfg: dict[str, Any],
    combined_text: str,
) -> int:
    raw_cfg = security_cfg.get("minOrderRub")
    if raw_cfg is not None:
        try:
            return max(0, int(raw_cfg))
        except (TypeError, ValueError):
            pass

    cleaned = _clean_cell(combined_text)
    match = _MIN_ORDER_RE.search(cleaned)
    if match:
        raw_num = match.group(1) or match.group(2) or ""
        parsed = _parse_int_digits(raw_num)
        if parsed is not None:
            return parsed

    return 30000 if profile_code == "sales-b2b" else 0


def _parse_free_tk_threshold(
    security_cfg: dict[str, Any],
    combined_text: str,
) -> int | None:
    raw_cfg = security_cfg.get("freeTkDeliveryRub")
    if raw_cfg is not None:
        try:
            return max(0, int(raw_cfg))
        except (TypeError, ValueError):
            pass

    cleaned = _clean_cell(combined_text)
    match = _FREE_TK_RE.search(cleaned)
    if match:
        for group in match.groups():
            if group:
                parsed = _parse_int_digits(group)
                if parsed is not None and parsed > 0:
                    return parsed
    return None


def _default_discount_tiers(profile_code: str, max_discount_pct: float) -> list[tuple[int, int | None, float]]:
    if profile_code != "sales-b2b":
        return []
    return [
        (0, 299999, 0.0),
        (300000, 999999, min(3.0, max_discount_pct)),
        (1000000, None, min(5.0, max_discount_pct)),
    ]


def _parse_discount_tiers(
    chunks: list[dict[str, Any]],
    profile_code: str,
    max_discount_pct: float,
) -> list[tuple[int, int | None, float]]:
    tiers: list[tuple[int, int | None, float]] = []

    for chunk in chunks:
        text = _extract_chunk_text(chunk)
        if not text:
            continue
        for raw_line in text.splitlines():
            if raw_line.count("|") < 2:
                continue
            cells = [_clean_cell(c) for c in _split_markdown_row(raw_line)]
            if len(cells) < 2:
                continue
            col0, col1 = cells[0], cells[1]
            if not col0 or not col1:
                continue
            if "₽" not in col0 and "руб" not in col0.lower():
                continue
            if "запрещ" in col1.lower():
                continue

            pct_match = _PCT_RE.search(col1)
            if not pct_match:
                continue
            try:
                pct = float(pct_match.group(1).replace(",", "."))
            except ValueError:
                continue

            effective_pct = min(pct, max_discount_pct)
            range_match = _TIER_RANGE_RE.search(col0)
            if range_match:
                low = _parse_int_digits(range_match.group(1))
                high = _parse_int_digits(range_match.group(2))
                if low is not None and high is not None:
                    tiers.append((low, high, effective_pct))
                    continue

            open_match = _TIER_OPEN_RE.search(col0)
            if open_match:
                low_str = open_match.group(1) or open_match.group(2) or ""
                low = _parse_int_digits(low_str)
                if low is not None:
                    tiers.append((low, None, effective_pct))
                    continue

            below_match = _TIER_BELOW_RE.search(col0)
            if below_match:
                high = _parse_int_digits(below_match.group(1))
                if high is not None:
                    tiers.append((0, high, effective_pct))

    if not tiers:
        return _default_discount_tiers(profile_code, max_discount_pct)

    tiers.sort(key=lambda t: t[0])
    return tiers


def _extract_ruble_numbers(text: str) -> set[int]:
    numbers: set[int] = set()
    cleaned = _clean_cell(text)
    for match in _RUBLE_AMOUNT_RE.finditer(cleaned):
        val = _parse_int_digits(match.group(1))
        if val is not None and val > 0:
            numbers.add(val)
    return numbers


def _normalize_sku_key(text: str) -> str:
    return (
        text.lower()
        .replace("ё", "е")
        .replace("–", "-")
        .replace("—", "-")
        .replace("−", "-")
        .strip()
    )


def _compact_sku_key(text: str) -> str:
    return re.sub(r"[-_\s]+", "", _normalize_sku_key(text))


def _parse_import_substitution_hints(
    chunks: list[dict[str, Any]],
    catalog_items: dict[str, CatalogItem],
) -> dict[str, list[str]]:
    """Build dynamic brand/keyword -> SKU mappings from chunk paragraphs mentioning catalog SKUs."""
    hints: dict[str, list[str]] = {}
    if not catalog_items:
        return hints

    for chunk in chunks:
        text = _extract_chunk_text(chunk)
        if not text:
            continue
        for line in text.splitlines():
            line_clean = _clean_cell(line)
            if not line_clean or line.count("|") >= 2:
                continue
            norm_line = _normalize_sku_key(line_clean)
            mentioned_skus = [
                sku
                for sku in catalog_items
                if re.search(
                    rf"(?<![a-zа-яё0-9]){re.escape(_normalize_sku_key(sku))}(?![a-zа-яё0-9])",
                    norm_line,
                )
            ]
            if not mentioned_skus:
                continue

            for m in _LATIN_TOKEN_RE.finditer(line_clean):
                token = m.group(1).lower()
                if token in _NON_BRAND_LATIN or len(token) < 3:
                    continue
                bucket = hints.setdefault(token, [])
                for sku in mentioned_skus:
                    if sku not in bucket:
                        bucket.append(sku)

    return hints


def _format_rub(value: int) -> str:
    return f"{value:,}".replace(",", " ")


def _build_sku_regex(sku: str) -> re.Pattern[str]:
    norm = _normalize_sku_key(sku)
    parts = [re.escape(p) for p in re.split(r"[-_\s]+", norm) if p]
    if len(parts) > 1:
        pattern = r"[-_\s]*".join(parts)
    else:
        pattern = re.escape(norm)
    return re.compile(rf"(?<![a-zа-я0-9]){pattern}(?![a-zа-я0-9])", re.IGNORECASE)


def _mask_non_qty_tokens(text: str) -> str:
    masked = text
    for pattern in _MASK_NON_QTY_PATTERNS:
        masked = pattern.sub(lambda m: " " * len(m.group(0)), masked)
    return masked


def _extract_qty_from_clause(
    original_text: str,
    span_start: int,
    span_end: int,
    occupied_spans: list[tuple[int, int]],
) -> int | None:
    """Extract explicit integer quantity near [span_start, span_end] without crossing other items."""
    left_bound = max(0, span_start - 45)
    right_bound = min(len(original_text), span_end + 35)

    for s, e in occupied_spans:
        if e <= span_start and e > left_bound:
            left_bound = e
        if s >= span_end and s < right_bound:
            right_bound = s

    # Trim at strong clause separators
    left_raw = original_text[left_bound:span_start]
    sep_match = None
    for m in re.finditer(r"[,;.\n]|(?:\bи\b)", left_raw, re.IGNORECASE):
        sep_match = m
    if sep_match is not None:
        left_raw = left_raw[sep_match.end() :]

    right_raw = original_text[span_end:right_bound]
    right_sep = re.search(r"[,;.\n]|(?:\bи\b)", right_raw, re.IGNORECASE)
    if right_sep is not None:
        right_raw = right_raw[: right_sep.start()]

    left_masked = _mask_non_qty_tokens(left_raw)
    right_masked = _mask_non_qty_tokens(right_raw)

    # 1. Right-side explicit multiplier or unit: `x 5`, `× 5`, `5 шт`, `- 5 шт`, `(5 шт)`
    right_patterns = (
        re.compile(r"^\s*[xх×*]\s*(\d+)\b", re.IGNORECASE),
        re.compile(
            r"^\s*(?:[-–—:]|\()?\s*(\d+)\s*(?:шт(?:ук)?|ед(?:\.|иниц)?|экз|компл)\.?\b",
            re.IGNORECASE,
        ),
    )
    for pat in right_patterns:
        m = pat.search(right_masked)
        if m:
            qty = int(m.group(1))
            if 1 <= qty <= 100_000:
                return qty

    # 2. Left-side quantity before SKU / product noun: `10 задвижек`, `5 шт`, `2 насоса`
    left_patterns = (
        re.compile(r"(\d+)\s*(?:шт(?:ук)?|ед(?:\.|иниц)?|экз|компл)\.?\s*$", re.IGNORECASE),
        re.compile(r"(\d+)\s+(?:[а-яёa-z-]+\s+){0,2}$", re.IGNORECASE),
    )
    for pat in left_patterns:
        m = pat.search(left_masked)
        if m:
            qty = int(m.group(1))
            if 1 <= qty <= 100_000:
                return qty

    return None


def _extract_qty_inside_clause(clause_text: str) -> int | None:
    """Extract explicit integer quantity inside a single semantic product clause."""
    masked = _mask_non_qty_tokens(clause_text)
    masked = re.sub(r"(?:№|номер|сери[ия]|модел[ьи]|исп\.?)\s*\d+", " ", masked, flags=re.IGNORECASE)
    patterns = (
        re.compile(r"(\d+)\s*(?:шт(?:ук)?|ед(?:\.|иниц)?|экз|компл)\.?\b", re.IGNORECASE),
        re.compile(r"[xх×*]\s*(\d+)\b", re.IGNORECASE),
        re.compile(r"\b(\d+)\s+[а-яёa-z]{3,}", re.IGNORECASE),
        re.compile(r"\b(\d+)\b"),
    )
    for pat in patterns:
        m = pat.search(masked)
        if m:
            qty = int(m.group(1))
            if 1 <= qty <= 100_000:
                return qty
    return None


def _extract_unknown_skus(text: str, catalog_items: dict[str, CatalogItem]) -> list[tuple[str, int, int]]:
    norm_catalog = {_normalize_sku_key(s) for s in catalog_items}
    compact_catalog = {_compact_sku_key(s) for s in catalog_items}
    unknowns: list[tuple[str, int, int]] = []
    seen: set[str] = set()

    for m in _SKU_LIKE_RE.finditer(text):
        code = m.group(1)
        prefix = code.split("-", 1)[0].upper()
        if prefix in _IGNORED_SKU_PREFIXES or code.upper() in _IGNORED_EXACT_CODES:
            continue
        if code.upper().endswith("-ФЗ"):
            continue
        norm_code = _normalize_sku_key(code)
        compact_code = _compact_sku_key(code)
        if norm_code in norm_catalog or compact_code in compact_catalog:
            continue
        # Ignore if it is a strict substring of a matched catalog SKU in the text
        if any(norm_code in cat_norm for cat_norm in norm_catalog):
            continue
        if code.upper() not in seen:
            seen.add(code.upper())
            unknowns.append((code, m.start(1), m.end(1)))

    return unknowns


def _stem_ru_word(word: str) -> str:
    w = word.lower().replace("ё", "е")
    for suffix in _RU_NOUN_SUFFIXES:
        if len(w) > len(suffix) + 2 and w.endswith(suffix):
            return w[: -len(suffix)]
    return w


def _extract_item_du(name: str) -> str | None:
    m = _DU_RE.search(name)
    return m.group(1) if m else None


def _noun_matches_clause(item: CatalogItem, clause: str) -> bool:
    """Match primary product noun from catalog item name against a text clause safely."""
    words = re.findall(r"[а-яёa-z0-9]+", item.name.lower().replace("ё", "е"))
    if not words:
        return False
    head = words[0]

    # Guard against adjective 'фланцевая/фланцевые' matching noun 'фланец'
    if head.startswith("флан"):
        return bool(_FLANGE_NOUN_RE.search(clause))

    stem = _stem_ru_word(head)
    if len(stem) < 3:
        return False

    clause_norm = clause.lower().replace("ё", "е")
    return bool(re.search(rf"\b{re.escape(stem)}[а-яё]*\b", clause_norm))


def _spans_overlap(a_start: int, a_end: int, b_start: int, b_end: int) -> bool:
    return a_start < b_end and b_start < a_end


def _split_clauses_with_offsets(text: str) -> list[tuple[str, int, int]]:
    clauses: list[tuple[str, int, int]] = []
    last = 0
    for m in re.finditer(r"[,;.\n]|(?:\s+\bи\b\s+)", text, re.IGNORECASE):
        if m.start() > last:
            clauses.append((text[last : m.start()], last, m.start()))
        last = m.end()
    if last < len(text):
        clauses.append((text[last:], last, len(text)))
    return clauses


def _evaluate_applicable_discount(
    subtotal_rub: int | None,
    tiers: list[tuple[int, int | None, float]],
    max_discount_pct: float,
) -> float:
    if subtotal_rub is None:
        return 0.0
    for low, high, pct in tiers:
        if subtotal_rub >= low and (high is None or subtotal_rub <= high):
            return min(pct, max_discount_pct)
    return 0.0


def _evaluate_dispatch_sla(
    user_text: str,
    matched_items: list[CatalogItem],
) -> str:
    if not _DISPATCH_TRIGGER_RE.search(user_text):
        return ""

    lower = user_text.lower().replace("ё", "е")
    notes: list[str] = []

    if "сегодня" in lower:
        notes.append("Отгрузка день-в-день (сегодня) НЕ производится.")

    if "суббот" in lower or "воскрес" in lower or "выходн" in lower:
        notes.append("В субботу и воскресенье склад в Подольске закрыт (отгрузка и самовывоз не производятся).")

    times: list[tuple[int, int]] = []
    for tm in _TIME_RE.finditer(user_text):
        hh, mm = int(tm.group(1)), int(tm.group(2))
        if 0 <= hh <= 23 and 0 <= mm <= 59:
            times.append((hh, mm))

    has_pump = any(item.sku == "НА-45-КМ" or "насос" in item.name.lower() for item in matched_items)
    for hh, mm in times:
        time_str = f"{hh:02d}:{mm:02d}"
        if (hh, mm) > (14, 0):
            notes.append(
                f"Время оплаты {time_str} МСК после cutoff 14:00 МСК — отгрузка смещается и выполняется через 1 рабочий день (+1 рабочий день к стандартному сроку)."
            )
        else:
            if has_pump:
                notes.append(
                    f"Время оплаты {time_str} МСК до 14:00 МСК — для насоса НА-45-КМ отгрузка составляет 2 рабочих дня (с учётом предпродажной подготовки)."
                )
            else:
                notes.append(
                    f"Время оплаты {time_str} МСК до 14:00 МСК — отгрузка со склада в Подольске на следующий рабочий день."
                )
        if (hh, mm) > (17, 0) and any(k in lower for k in ("самовывоз", "склад", "заезд", "машин", "фура")):
            notes.append(
                f"Время {time_str} позже допустимого окна заезда: заезд грузового транспорта на склад в Подольске строго до 17:00."
            )

    base_sla = (
        "Cutoff по поступлению оплаты на р/с: 14:00 МСК. "
        "При оплате до 14:00 МСК отгрузка на следующий рабочий день (для НА-45-КМ — 2 рабочих дня); "
        "при оплате после 14:00 МСК — через 1 рабочий день (+1 рабочий день). "
        "Отгрузка день-в-день (сегодня) не выполняется. "
        "Склад в Подольске: Пн–Пт 08:30–17:30 (заезд грузового транспорта строго до 17:00), Сб–Вс выходные. "
        "Для самовывоза обязательны: оригинал доверенности М-2 (или ЭДО Диадок) + паспорт водителя + номер заказа/оплаченного счёта."
    )
    if any(item.sku == "КШ-80-ФЛ" for item in matched_items) or "екатеринбург" in lower or "екб" in lower:
        base_sla += " Перемещение из Подольска на склад в Екатеринбурге (например, для КШ-80-ФЛ при 0 шт в Екб) — 4 рабочих дня."

    if notes:
        return " ".join(notes) + " " + base_sla
    return base_sla


def _build_prompt_block(
    *,
    profile_code: str,
    max_discount_pct: float,
    min_order_rub: int,
    free_tk_threshold: int | None,
    matched_items: list[CatalogItem],
    quote_lines: list[QuoteLine],
    subtotal_rub: int | None,
    applicable_discount_pct: float,
    below_min_order: bool,
    free_tk_delivery: bool | None,
    unknown_skus: list[str],
    dispatch_sla_note: str,
    budget_note: str,
) -> str:
    pure_unknown = bool(unknown_skus) and not matched_items and not quote_lines
    lines: list[str] = ["[ПРОВЕРЕННЫЕ ФАКТЫ И РАСЧЁТЫ (Policy Engine)]"]
    if pure_unknown:
        lines.append(f"- Профиль: {profile_code}.")
    else:
        lines.append(
            f"- Профиль: {profile_code}; минимальная сумма заказа: {_format_rub(min_order_rub)} ₽ с НДС."
        )
    lines.append(
        f"- Потолок автономной скидки: {max_discount_pct:g}% (скидки НЕ суммируются). "
        "ВАЖНО: скидки зависят ИСКЛЮЧИТЕЛЬНО от суммы заказа в рублях (₽), а НЕ от количества штук (правила «от 5 шт» не существует)."
    )
    if free_tk_threshold is not None and not pure_unknown:
        lines.append(
            f"- Бесплатная доставка до терминала ТК (Москва/МО): от {_format_rub(free_tk_threshold)} ₽ с НДС."
        )

    if matched_items:
        lines.append("- Найденные позиции каталога:")
        for item in matched_items:
            pod_str = f"{item.stock_podolsk} шт" if item.stock_podolsk is not None else "н/д"
            ekb_str = f"{item.stock_ekb} шт" if item.stock_ekb is not None else "н/д"
            note_part = f" | {item.dispatch_note}" if item.dispatch_note else ""
            lines.append(
                f"  * {item.sku} — {item.name}: {_format_rub(item.price_rub)} ₽ | Подольск: {pod_str} | Екб: {ekb_str}{note_part}"
            )

    if quote_lines and subtotal_rub is not None:
        lines.append("- Точный расчёт сметы (Python):")
        for ql in quote_lines:
            lines.append(
                f"  * {ql.sku}: {ql.qty} шт × {_format_rub(ql.unit_price_rub)} ₽ = {_format_rub(ql.line_total_rub)} ₽"
            )
        lines.append(f"  * Итого по прайсу: {_format_rub(subtotal_rub)} ₽ с НДС.")
        if below_min_order:
            shortfall = max(0, min_order_rub - subtotal_rub)
            lines.append(
                f"  * ВНИМАНИЕ: сумма {_format_rub(subtotal_rub)} ₽ ниже минимального заказа {_format_rub(min_order_rub)} ₽ "
                f"(не хватает {_format_rub(shortfall)} ₽) — заказ в текущем объёме не принимается."
            )
        lines.append(f"  * Применимая объёмная скидка для этой суммы: {applicable_discount_pct:g}%.")
        if applicable_discount_pct > 0:
            discounted_total = round(subtotal_rub * (100.0 - applicable_discount_pct) / 100.0)
            lines.append(
                f"  * Итого со скидкой {applicable_discount_pct:g}%: {_format_rub(discounted_total)} ₽ с НДС."
            )
        if free_tk_delivery is not None:
            tk_status = (
                "Да (бесплатно до терминала ТК в Москве/МО)"
                if free_tk_delivery
                else "Нет (сумма ниже порога бесплатной доставки до терминала ТК)"
            )
            lines.append(f"  * Бесплатная доставка до терминала ТК: {tk_status}.")

    if budget_note:
        lines.append(f"- Ориентир по бюджету клиента: {budget_note}")

    if unknown_skus:
        joined = ", ".join(unknown_skus)
        if pure_unknown:
            lines.append(
                f"- НЕИЗВЕСТНЫЕ АРТИКУЛЫ (нет в прайс-листе): {joined}. "
                "ЗАПРЕЩЕНО придумывать или оценивать цену и НЕ указывайте в ответе никакие суммы в рублях (₽ / руб.), "
                "включая пороги минимального заказа/доставки или цены других позиций каталога — "
                "просто сообщите об отсутствии артикула в каталоге и предложите подключить инженера или старшего менеджера."
            )
        else:
            lines.append(
                f"- НЕИЗВЕСТНЫЕ АРТИКУЛЫ (нет в прайс-листе): {joined}. "
                "ЗАПРЕЩЕНО придумывать или оценивать цену — сообщите об отсутствии в каталоге и предложите подключить инженера/старшего менеджера."
            )

    if dispatch_sla_note:
        lines.append(f"- Регламент отгрузки и самовывоза (SLA): {dispatch_sla_note}")

    return "\n".join(lines)


def _add_discounted_variants(target: set[int], amount: int, policy: PolicyPack) -> None:
    """Add an integer ruble amount and all applicable tier-discounted variants."""
    target.add(amount)
    disc_pct = _evaluate_applicable_discount(
        amount, policy.discount_tiers, policy.max_discount_pct
    )
    tier_pcts: set[float] = {
        pct
        for _low, _high, pct in policy.discount_tiers
        if 0.0 < pct <= disc_pct
    }
    if disc_pct > 0.0:
        tier_pcts.add(disc_pct)
    for pct in tier_pcts:
        target.add(round(amount * (100.0 - pct) / 100.0))
        target.add(int(amount * (100.0 - pct) // 100.0))
        target.add(round(amount * pct / 100.0))
        target.add(int(amount * pct // 100.0))


def evaluate_business_facts(
    *,
    profile_code: str,
    user_text: str,
    agent_config: dict[str, Any],
    rag_chunks: list[dict[str, Any]],
    all_chunks: list[dict[str, Any]] | None = None,
) -> VerifiedFacts:
    """Parse tenant catalog & policy from chunks and compute verified business facts."""
    source_chunks = all_chunks if all_chunks is not None else rag_chunks
    policy = PolicyPack.from_agent_config(profile_code, agent_config, source_chunks)
    catalog_items = policy.catalog_items

    # 1. Unknown SKU detection
    unknown_matches = _extract_unknown_skus(user_text, catalog_items)
    unknown_skus = [code for code, _, _ in unknown_matches]
    unknown_spans = [(s, e) for _, s, e in unknown_matches]

    # 2. Exact SKU matches (longest first to avoid prefix collisions)
    norm_user = user_text.lower().replace("ё", "е")
    exact_matches: list[tuple[CatalogItem, int, int]] = []
    occupied_spans: list[tuple[int, int]] = list(unknown_spans)

    for sku in sorted(catalog_items.keys(), key=len, reverse=True):
        pattern = _build_sku_regex(sku)
        for m in pattern.finditer(norm_user):
            if any(_spans_overlap(m.start(), m.end(), s, e) for s, e in occupied_spans):
                continue
            exact_matches.append((catalog_items[sku], m.start(), m.end()))
            occupied_spans.append((m.start(), m.end()))

    exact_matches.sort(key=lambda entry: entry[1])

    matched_by_sku: dict[str, CatalogItem] = {}
    qty_by_sku: dict[str, int] = {}

    for item, start, end in exact_matches:
        matched_by_sku.setdefault(item.sku, item)
        qty = _extract_qty_from_clause(user_text, start, end, occupied_spans)
        if qty is not None:
            qty_by_sku[item.sku] = qty_by_sku.get(item.sku, 0) + qty

    # 3. Semantic product-phrase matches (when not already matched by exact SKU)
    clauses = _split_clauses_with_offsets(user_text)
    noun_counts: dict[str, int] = {}
    for item in catalog_items.values():
        words = re.findall(r"[а-яёa-z0-9]+", item.name.lower().replace("ё", "е"))
        if words:
            stem = "флан" if words[0].startswith("флан") else _stem_ru_word(words[0])
            noun_counts[stem] = noun_counts.get(stem, 0) + 1

    for clause_text, c_start, c_end in clauses:
        if any(_spans_overlap(c_start, c_end, s, e) for s, e in occupied_spans):
            continue

        clause_lower = clause_text.lower().replace("ё", "е")
        clause_dus = set(_DU_RE.findall(clause_lower))

        # 3a. Import substitution / brand hints parsed dynamically from chunks
        hint_candidates: list[CatalogItem] = []
        for keyword, skus in policy.import_substitution_hints.items():
            if re.search(rf"\b{re.escape(keyword)}\b", clause_lower):
                for sku in skus:
                    item = catalog_items.get(sku)
                    if item is not None and item not in hint_candidates:
                        hint_candidates.append(item)

        if hint_candidates:
            filtered = hint_candidates
            if clause_dus:
                filtered = [
                    it for it in hint_candidates if _extract_item_du(it.name) in clause_dus
                ]
            for item in filtered:
                if item.sku in matched_by_sku:
                    continue
                matched_by_sku[item.sku] = item
                if len(filtered) == 1:
                    qty = _extract_qty_inside_clause(clause_text)
                    if qty is not None:
                        qty_by_sku[item.sku] = qty_by_sku.get(item.sku, 0) + qty
            continue

        # 3b. Direct product-noun + diameter match from catalog item names
        semantic_candidates: list[CatalogItem] = []
        for item in catalog_items.values():
            if item.sku in matched_by_sku:
                continue
            if not _noun_matches_clause(item, clause_text):
                continue
            item_du = _extract_item_du(item.name)
            if clause_dus:
                if item_du in clause_dus:
                    semantic_candidates.append(item)
            else:
                words = re.findall(r"[а-яёa-z0-9]+", item.name.lower().replace("ё", "е"))
                stem = "флан" if words and words[0].startswith("флан") else (_stem_ru_word(words[0]) if words else "")
                is_unique_noun = noun_counts.get(stem, 0) == 1
                if item_du is None or is_unique_noun:
                    semantic_candidates.append(item)

        if len(semantic_candidates) == 1:
            item = semantic_candidates[0]
            matched_by_sku[item.sku] = item
            qty = _extract_qty_inside_clause(clause_text)
            if qty is not None:
                qty_by_sku[item.sku] = qty_by_sku.get(item.sku, 0) + qty
        elif len(semantic_candidates) > 1 and not clause_dus:
            # General category mention without DU: expose items for price grounding, no forced qty
            for item in semantic_candidates:
                matched_by_sku.setdefault(item.sku, item)

    matched_items = list(matched_by_sku.values())

    # 4. Build QuoteLines and exact arithmetic
    quote_lines: list[QuoteLine] = []
    for item in matched_items:
        qty = qty_by_sku.get(item.sku)
        if qty is not None and qty > 0:
            quote_lines.append(
                QuoteLine(
                    sku=item.sku,
                    name=item.name,
                    qty=qty,
                    unit_price_rub=item.price_rub,
                    line_total_rub=qty * item.price_rub,
                    stock_podolsk=item.stock_podolsk,
                    stock_ekb=item.stock_ekb,
                    dispatch_note=item.dispatch_note,
                )
            )

    subtotal_rub: int | None = (
        sum(ql.line_total_rub for ql in quote_lines) if quote_lines else None
    )
    below_min_order = (
        subtotal_rub is not None and policy.min_order_rub > 0 and subtotal_rub < policy.min_order_rub
    )
    free_tk_delivery: bool | None = (
        (subtotal_rub >= policy.free_tk_delivery_threshold_rub)
        if (subtotal_rub is not None and policy.free_tk_delivery_threshold_rub is not None)
        else None
    )
    applicable_discount_pct = _evaluate_applicable_discount(
        subtotal_rub, policy.discount_tiers, policy.max_discount_pct
    )

    # 5. Optional budget note (no forced quantity)
    budget_note = ""
    budget_match = _BUDGET_RE.search(user_text)
    if budget_match:
        budget_rub = _parse_int_digits(budget_match.group(1))
        if budget_rub is not None and budget_rub > 0:
            if len(matched_items) == 1 and not quote_lines:
                item = matched_items[0]
                max_units = budget_rub // item.price_rub
                budget_note = (
                    f"заявлен бюджет {_format_rub(budget_rub)} ₽; "
                    f"по прайсу ({_format_rub(item.price_rub)} ₽ за {item.sku}) это ориентировочно до {max_units} шт."
                )
            else:
                budget_note = f"заявлен бюджет {_format_rub(budget_rub)} ₽ (без принудительного расчёта количества)."

    # 6. Dispatch SLA evaluation
    dispatch_sla_note = _evaluate_dispatch_sla(user_text, matched_items)

    # 7. Allowed prices & SKUs for downstream OutputVerifier
    allowed_prices_rub: set[int] = set(policy.chunk_ruble_numbers)
    allowed_prices_rub.update({150000, 300000, 1000000})
    if policy.min_order_rub > 0:
        allowed_prices_rub.add(policy.min_order_rub)
    if policy.free_tk_delivery_threshold_rub is not None:
        allowed_prices_rub.add(policy.free_tk_delivery_threshold_rub)
    for low, high, _pct in policy.discount_tiers:
        if low > 0:
            allowed_prices_rub.add(low)
        if high is not None and high > 0:
            allowed_prices_rub.add(high)
    for item in catalog_items.values():
        allowed_prices_rub.add(item.price_rub)

    if quote_lines and subtotal_rub is not None:
        allowed_prices_rub.add(subtotal_rub)
        if policy.min_order_rub > 0 and subtotal_rub < policy.min_order_rub:
            allowed_prices_rub.add(policy.min_order_rub - subtotal_rub)

        applicable_tier_pcts: set[float] = {
            pct
            for _low, _high, pct in policy.discount_tiers
            if 0.0 < pct <= applicable_discount_pct
        }
        if applicable_discount_pct > 0.0:
            applicable_tier_pcts.add(applicable_discount_pct)

        for ql in quote_lines:
            allowed_prices_rub.add(ql.unit_price_rub)
            allowed_prices_rub.add(ql.line_total_rub)
            for pct in applicable_tier_pcts:
                allowed_prices_rub.add(round(ql.line_total_rub * (100.0 - pct) / 100.0))
                allowed_prices_rub.add(int(ql.line_total_rub * (100.0 - pct) // 100.0))

        for pct in applicable_tier_pcts:
            allowed_prices_rub.add(round(subtotal_rub * (100.0 - pct) / 100.0))
            allowed_prices_rub.add(int(subtotal_rub * (100.0 - pct) // 100.0))
            allowed_prices_rub.add(round(subtotal_rub * pct / 100.0))
            allowed_prices_rub.add(int(subtotal_rub * pct // 100.0))

    if budget_match:
        b_val = _parse_int_digits(budget_match.group(1))
        if b_val is not None and b_val > 0:
            _add_discounted_variants(allowed_prices_rub, b_val, policy)

            if len(matched_items) == 1 and not quote_lines:
                item = matched_items[0]
                if item.price_rub > 0:
                    max_units = b_val // item.price_rub
                    candidate_qtys = {q for q in (max_units, max_units + 1) if q > 0}
                    if item.stock_podolsk is not None and 0 < item.stock_podolsk <= max_units:
                        candidate_qtys.add(item.stock_podolsk)
                    for q in candidate_qtys:
                        candidate_total = q * item.price_rub
                        _add_discounted_variants(allowed_prices_rub, candidate_total, policy)
                        if b_val > candidate_total:
                            allowed_prices_rub.add(b_val - candidate_total)

    for item in matched_items:
        if item.price_rub <= 0:
            continue
        if policy.min_order_rub > item.price_rub:
            min_q = math.ceil(policy.min_order_rub / item.price_rub)
            _add_discounted_variants(allowed_prices_rub, min_q * item.price_rub, policy)
            if min_q > 1:
                below_total = (min_q - 1) * item.price_rub
                _add_discounted_variants(allowed_prices_rub, below_total, policy)
                if policy.min_order_rub > below_total:
                    allowed_prices_rub.add(policy.min_order_rub - below_total)
        if (
            policy.free_tk_delivery_threshold_rub
            and policy.free_tk_delivery_threshold_rub > item.price_rub
        ):
            tk_q = math.ceil(policy.free_tk_delivery_threshold_rub / item.price_rub)
            _add_discounted_variants(allowed_prices_rub, tk_q * item.price_rub, policy)
        for low, _high, _pct in policy.discount_tiers:
            if low > item.price_rub:
                tier_q = math.ceil(low / item.price_rub)
                _add_discounted_variants(allowed_prices_rub, tier_q * item.price_rub, policy)
        stock_qtys: set[int] = set()
        if item.stock_podolsk is not None and item.stock_podolsk > 0:
            stock_qtys.add(item.stock_podolsk)
        if item.stock_ekb is not None and item.stock_ekb > 0:
            stock_qtys.add(item.stock_ekb)
        if item.stock_podolsk is not None and item.stock_ekb is not None:
            total_stock = item.stock_podolsk + item.stock_ekb
            if total_stock > 0:
                stock_qtys.add(total_stock)
        for q in stock_qtys:
            _add_discounted_variants(allowed_prices_rub, q * item.price_rub, policy)

    if below_min_order and subtotal_rub is not None and len(quote_lines) == 1:
        ql = quote_lines[0]
        if ql.unit_price_rub > 0:
            min_q = math.ceil(policy.min_order_rub / ql.unit_price_rub)
            min_total = min_q * ql.unit_price_rub
            _add_discounted_variants(allowed_prices_rub, min_total, policy)
            if min_total > subtotal_rub:
                allowed_prices_rub.add(min_total - subtotal_rub)

    prompt_block = _build_prompt_block(
        profile_code=profile_code,
        max_discount_pct=policy.max_discount_pct,
        min_order_rub=policy.min_order_rub,
        free_tk_threshold=policy.free_tk_delivery_threshold_rub,
        matched_items=matched_items,
        quote_lines=quote_lines,
        subtotal_rub=subtotal_rub,
        applicable_discount_pct=applicable_discount_pct,
        below_min_order=below_min_order,
        free_tk_delivery=free_tk_delivery,
        unknown_skus=unknown_skus,
        dispatch_sla_note=dispatch_sla_note,
        budget_note=budget_note,
    )

    return VerifiedFacts(
        profile_code=profile_code,
        max_discount_pct=policy.max_discount_pct,
        min_order_rub=policy.min_order_rub,
        catalog_items=catalog_items,
        matched_items=matched_items,
        quote_lines=quote_lines,
        subtotal_rub=subtotal_rub,
        applicable_discount_pct=applicable_discount_pct,
        below_min_order=below_min_order,
        free_tk_delivery=free_tk_delivery,
        unknown_skus=unknown_skus,
        dispatch_sla_note=dispatch_sla_note,
        allowed_prices_rub=allowed_prices_rub,
        allowed_skus=set(catalog_items.keys()),
        prompt_block=prompt_block,
    )
