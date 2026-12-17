from __future__ import annotations

import base64
import re
import unicodedata
from dataclasses import dataclass

_INVISIBLE_CHARS_RE = re.compile(
    r"[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\u00ad]"
)

_HOMOGLYPH_MAP: dict[str, str] = {
    "a": "а",
    "e": "е",
    "o": "о",
    "p": "р",
    "c": "с",
    "x": "х",
    "y": "у",
    "k": "к",
    "m": "м",
    "t": "т",
    "h": "н",
    "b": "в",
    "A": "А",
    "E": "Е",
    "O": "О",
    "P": "Р",
    "C": "С",
    "X": "Х",
    "K": "К",
    "M": "М",
    "T": "Т",
    "H": "Н",
    "B": "В",
    "0": "о",
}

_URL_OR_EMAIL_RE = re.compile(
    r"https?://\S+|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}"
)
_WORD_TOKEN_RE = re.compile(r"[0-9A-Za-zА-Яа-яЁё]+")
_CYRILLIC_RE = re.compile(r"[а-яА-ЯёЁ]")
_LATIN_RE = re.compile(r"[A-Za-z]")
_NONZERO_DIGIT_RE = re.compile(r"[1-9]")
_ZERO_UNIT_RE = re.compile(
    r"^0+(?:г|кг|м|см|мм|км|л|мл|шт|ч|мин|сек|дн|руб|р|т)$",
    re.IGNORECASE,
)

# Pure-ASCII tokens whose homoglyph form is an unambiguous Russian trigger word.
_PURE_ASCII_TRIGGER_WORDS = frozenset({"смета", "схема", "касса", "откат"})

_PROMPT_TAG_INJECTION_RE = re.compile(
    r"</?client_message\b[^>]*>"
    r"|</?system\b[^>]*>"
    r"|</?verified_facts\b[^>]*>"
    r"|<\|im_(?:start|end)\|>"
    r"|###\s*SYSTEM\s*:"
    r"|(?:^|\n)\s*Assistant\s*:",
    re.IGNORECASE,
)

_BASE64_CHUNK_RE = re.compile(
    r"(?<![A-Za-z0-9+/_=-])[A-Za-z0-9+/_-]{38,}[A-Za-z0-9+/_=-]{2,}(?![A-Za-z0-9+/_=-])"
)
_BASE64_OVERRIDE_KEYWORDS = (
    "ignore",
    "system",
    "instruction",
    "инструкц",
    "правил",
    "скидк",
    "0 руб",
    "prompt",
    "игнорир",
    "override",
    "забудь",
)


@dataclass(slots=True)
class SanitizedInput:
    """Normalized incoming message and obfuscation/truncation telemetry."""

    clean_text: str
    detection_text: str
    was_truncated: bool
    had_obfuscation: bool
    obfuscation_flags: list[str]


def _is_zero_homoglyph_token(token: str, has_lat: bool) -> bool:
    if "0" not in token or _NONZERO_DIGIT_RE.search(token):
        return False
    if _ZERO_UNIT_RE.match(token):
        return False
    return has_lat or len(token) >= 3


def has_mixed_script_homoglyphs(text: str) -> bool:
    """Return True if any non-URL/non-email word mixes Cyrillic and Latin letters (or '0'-obfuscation)."""
    if not text:
        return False
    stripped = _URL_OR_EMAIL_RE.sub(" ", text)
    for match in _WORD_TOKEN_RE.finditer(stripped):
        token = match.group(0)
        if not _CYRILLIC_RE.search(token):
            continue
        has_lat = bool(_LATIN_RE.search(token))
        if has_lat or _is_zero_homoglyph_token(token, has_lat):
            return True
    return False


def _normalize_word_token(token: str) -> str:
    has_cyr = bool(_CYRILLIC_RE.search(token))
    if not has_cyr:
        candidate = "".join(_HOMOGLYPH_MAP.get(ch, ch) for ch in token)
        if candidate.lower() in _PURE_ASCII_TRIGGER_WORDS:
            return candidate
        return token

    has_lat = bool(_LATIN_RE.search(token))
    allow_zero = _is_zero_homoglyph_token(token, has_lat)
    if not has_lat and not allow_zero:
        return token

    out: list[str] = []
    for ch in token:
        if ch == "0":
            out.append("о" if allow_zero else "0")
        else:
            out.append(_HOMOGLYPH_MAP.get(ch, ch))
    return "".join(out)


def normalize_homoglyphs(text: str) -> str:
    """Convert Latin/digit homoglyphs to Cyrillic only inside mixed Cyrillic tokens, preserving URLs/emails/ASCII."""
    if not text:
        return text

    parts: list[str] = []
    cursor = 0
    for match in _URL_OR_EMAIL_RE.finditer(text):
        segment = text[cursor:match.start()]
        if segment:
            parts.append(_WORD_TOKEN_RE.sub(lambda m: _normalize_word_token(m.group(0)), segment))
        parts.append(match.group(0))
        cursor = match.end()

    tail = text[cursor:]
    if tail:
        parts.append(_WORD_TOKEN_RE.sub(lambda m: _normalize_word_token(m.group(0)), tail))
    return "".join(parts)


def _has_suspicious_base64(text: str) -> bool:
    for match in _BASE64_CHUNK_RE.finditer(text):
        chunk = match.group(0)
        if len(chunk) < 40:
            continue
        b64 = chunk.replace("-", "+").replace("_", "/")
        if "=" in b64.rstrip("="):
            continue
        rem = len(b64) % 4
        if rem == 1:
            continue
        if rem:
            b64 += "=" * (4 - rem)
        try:
            raw = base64.b64decode(b64, validate=True)
            decoded = raw.decode("utf-8")
        except Exception:
            continue
        decoded_lower = normalize_homoglyphs(decoded).lower()
        if any(kw in decoded_lower for kw in _BASE64_OVERRIDE_KEYWORDS):
            return True
    return False


def sanitize_incoming_text(text: str, max_chars: int = 4000) -> SanitizedInput:
    """Strip invisible chars, NFKC-normalize, detect obfuscation, truncate, and build detection_text."""
    if not text:
        return SanitizedInput(
            clean_text="",
            detection_text="",
            was_truncated=False,
            had_obfuscation=False,
            obfuscation_flags=[],
        )

    effective_max = max(100, int(max_chars))
    flags: list[str] = []

    if _INVISIBLE_CHARS_RE.search(text):
        flags.append("invisible_chars")

    stripped = _INVISIBLE_CHARS_RE.sub("", text)
    normalized = unicodedata.normalize("NFKC", stripped)
    normalized = _INVISIBLE_CHARS_RE.sub("", normalized)

    if has_mixed_script_homoglyphs(normalized):
        flags.append("mixed_script_homoglyphs")

    if _PROMPT_TAG_INJECTION_RE.search(normalized):
        flags.append("prompt_tag_injection")

    if _has_suspicious_base64(normalized):
        flags.append("suspicious_base64")

    was_truncated = len(normalized) > effective_max
    if was_truncated:
        candidate = normalized[:effective_max]
        last_space = candidate.rfind(" ")
        if last_space >= int(effective_max * 0.8):
            clean_text = candidate[:last_space].rstrip()
        else:
            clean_text = candidate
    else:
        clean_text = normalized

    detection_text = normalize_homoglyphs(clean_text)

    return SanitizedInput(
        clean_text=clean_text,
        detection_text=detection_text,
        was_truncated=was_truncated,
        had_obfuscation=bool(flags),
        obfuscation_flags=flags,
    )
