from __future__ import annotations

import math
import re
import uuid
from collections import Counter
from typing import Any

_HEADING_RE = re.compile(r"^(#{1,4})\s+(.+?)\s*$")
_TABLE_SEP_RE = re.compile(r"^\s*\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)+\|?\s*$")
_TOKEN_RE = re.compile(r"[a-zа-яё0-9]+(?:-[a-zа-яё0-9]+)*", re.IGNORECASE)
_CODE_RE = re.compile(
    r"(?<![a-zа-яё0-9])"
    r"(?:[a-zа-яё]+[-_/]?\d+[a-zа-яё0-9_-]*|\d+[-_/][a-zа-яё0-9_-]*[a-zа-яё][a-zа-яё0-9_-]*)"
    r"(?![a-zа-яё0-9])",
    re.IGNORECASE,
)

_RUSSIAN_STOPWORDS = frozenset(
    {
        "и",
        "в",
        "во",
        "на",
        "по",
        "с",
        "со",
        "к",
        "ко",
        "о",
        "об",
        "обо",
        "от",
        "до",
        "из",
        "за",
        "у",
        "не",
        "ни",
        "но",
        "а",
        "да",
        "или",
        "ли",
        "бы",
        "же",
        "то",
        "что",
        "как",
        "для",
        "при",
        "про",
        "без",
        "над",
        "под",
        "между",
        "через",
        "это",
        "этот",
        "эта",
        "эти",
        "того",
        "том",
        "все",
        "вся",
        "ваш",
        "ваша",
        "ваше",
        "ваши",
        "наш",
        "наша",
        "наше",
        "наши",
        "мы",
        "вы",
        "он",
        "она",
        "оно",
        "они",
        "я",
        "ты",
        "уже",
        "еще",
        "так",
        "там",
        "тут",
        "где",
        "когда",
        "если",
        "чтобы",
        "быть",
        "есть",
        "был",
        "была",
        "были",
        "будет",
        "можно",
        "нужно",
        "надо",
        "очень",
        "более",
        "самый",
        "какой",
        "какая",
        "какие",
        "сколько",
        "пожалуйста",
        "подскажите",
        "скажите",
        "здравствуйте",
        "добрый",
        "день",
        "привет",
        "the",
        "and",
        "for",
        "with",
        "are",
        "was",
        "were",
        "this",
        "that",
        "from",
    }
)

# Ordered longest-first so inflectional endings strip cleanly while keeping a meaningful stem.
_RU_ENDINGS: tuple[str, ...] = (
    "иями",
    "ями",
    "ами",
    "ого",
    "ему",
    "ому",
    "ыми",
    "ими",
    "ией",
    "иям",
    "иях",
    "овать",
    "евать",
    "ться",
    "ешь",
    "ишь",
    "ете",
    "ите",
    "ают",
    "яют",
    "уют",
    "юют",
    "ний",
    "ный",
    "ная",
    "ное",
    "ные",
    "ных",
    "ным",
    "ной",
    "ную",
    "ать",
    "ять",
    "ить",
    "еть",
    "уть",
    "ия",
    "ие",
    "ию",
    "ей",
    "ой",
    "ая",
    "яя",
    "ое",
    "ее",
    "ые",
    "ых",
    "их",
    "ым",
    "им",
    "ом",
    "ем",
    "ам",
    "ям",
    "ах",
    "ях",
    "ов",
    "ев",
    "а",
    "я",
    "о",
    "е",
    "у",
    "ю",
    "ы",
    "и",
    "ь",
)


def _to_uuid(value: uuid.UUID | str) -> uuid.UUID:
    return value if isinstance(value, uuid.UUID) else uuid.UUID(str(value))


def _is_table_line(line: str) -> bool:
    stripped = line.strip()
    return stripped.startswith("|") and stripped.count("|") >= 2


def _join_with_heading(heading: str, body: str) -> str:
    clean_body = body.strip()
    if not heading:
        return clean_body
    if not clean_body:
        return heading
    if clean_body.startswith(heading):
        return clean_body
    return f"{heading}\n\n{clean_body}"


def _tail_overlap(text: str, overlap: int) -> str:
    if overlap <= 0 or not text:
        return ""
    if len(text) <= overlap:
        return text.strip()
    snippet = text[-overlap:]
    # Avoid cutting mid-word when possible
    first_space = snippet.find(" ")
    if 0 < first_space < len(snippet) - 10:
        snippet = snippet[first_space + 1 :]
    return snippet.strip()


def _split_oversized_paragraph(paragraph: str, max_body_chars: int, overlap: int) -> list[str]:
    if len(paragraph) <= max_body_chars:
        return [paragraph]

    # Try splitting by sentence boundaries or newlines first
    units = [u.strip() for u in re.split(r"(?<=[.!?])\s+|\n+", paragraph) if u.strip()]
    parts: list[str] = []
    current = ""

    for unit in units:
        if len(unit) > max_body_chars:
            if current:
                parts.append(current)
                current = ""
            # Hard word-boundary split for an abnormally long single line/sentence
            words = unit.split()
            word_buf = ""
            for word in words:
                candidate = f"{word_buf} {word}".strip() if word_buf else word
                if len(candidate) <= max_body_chars:
                    word_buf = candidate
                else:
                    if word_buf:
                        parts.append(word_buf)
                        tail = _tail_overlap(word_buf, overlap)
                        word_buf = f"{tail} {word}".strip() if tail and len(tail) + 1 + len(word) <= max_body_chars else word
                    else:
                        # Single token longer than max_body_chars
                        for idx in range(0, len(word), max_body_chars):
                            parts.append(word[idx : idx + max_body_chars])
                        word_buf = ""
            if word_buf:
                current = word_buf
            continue

        candidate = f"{current} {unit}".strip() if current else unit
        if len(candidate) <= max_body_chars:
            current = candidate
        else:
            if current:
                parts.append(current)
                tail = _tail_overlap(current, overlap)
                if tail and len(tail) + 1 + len(unit) <= max_body_chars:
                    current = f"{tail} {unit}".strip()
                else:
                    current = unit
            else:
                current = unit

    if current:
        parts.append(current)
    return parts


def _chunk_table_block(
    lines: list[str],
    heading: str,
    max_chars: int,
) -> list[str]:
    cleaned = [ln.rstrip() for ln in lines if ln.strip()]
    if not cleaned:
        return []

    has_header = len(cleaned) >= 2 and bool(_TABLE_SEP_RE.match(cleaned[1]))
    header_lines = cleaned[:2] if has_header else []
    data_lines = cleaned[2:] if has_header else cleaned
    header_block = "\n".join(header_lines)

    chunks: list[str] = []
    current_rows: list[str] = list(header_lines)

    for row in data_lines:
        candidate_lines = current_rows + [row]
        candidate_chunk = _join_with_heading(heading, "\n".join(candidate_lines))

        if len(candidate_chunk) <= max_chars:
            current_rows.append(row)
        else:
            # Flush existing rows if we have any data rows accumulated
            has_data_already = len(current_rows) > len(header_lines)
            if has_data_already:
                chunks.append(_join_with_heading(heading, "\n".join(current_rows)))
                current_rows = list(header_lines) + [row]
            else:
                # Even a single row + header exceeds max_chars; keep row intact
                chunks.append(_join_with_heading(heading, "\n".join(candidate_lines)))
                current_rows = list(header_lines)

    if len(current_rows) > len(header_lines) or (not has_header and current_rows):
        chunks.append(_join_with_heading(heading, "\n".join(current_rows)))
    elif not chunks and header_block:
        chunks.append(_join_with_heading(heading, header_block))

    return chunks


def chunk_document(
    text: str,
    source_name: str,
    max_chars: int = 900,
    overlap: int = 120,
) -> list[str]:
    """Split Markdown or plain text into section-aware chunks, keeping table rows intact."""
    _ = source_name  # Retained in signature for caller context / future metadata use
    if not text or not text.strip():
        return []

    max_chars = max(200, int(max_chars))
    effective_overlap = max(0, min(int(overlap), max_chars // 3))

    normalized = text.replace("\r\n", "\n").replace("\r", "\n")
    lines = normalized.split("\n")

    # Parse into sections: list of (heading, blocks) where each block is ("table", [lines]) or ("para", text)
    sections: list[tuple[str, list[tuple[str, Any]]]] = []
    current_heading = ""
    current_blocks: list[tuple[str, Any]] = []
    para_lines: list[str] = []
    table_lines: list[str] = []

    def flush_para() -> None:
        nonlocal para_lines
        if para_lines:
            joined = "\n".join(para_lines).strip()
            if joined:
                current_blocks.append(("para", joined))
            para_lines = []

    def flush_table() -> None:
        nonlocal table_lines
        if table_lines:
            current_blocks.append(("table", list(table_lines)))
            table_lines = []

    doc_title = ""
    for line in lines:
        heading_match = _HEADING_RE.match(line)
        if heading_match:
            flush_para()
            flush_table()
            if current_blocks:
                sections.append((current_heading, current_blocks))
            level = len(heading_match.group(1))
            clean_heading = line.strip()
            if level == 1:
                doc_title = clean_heading
                current_heading = clean_heading
            elif doc_title:
                current_heading = f"{doc_title}\n{clean_heading}"
            else:
                current_heading = clean_heading
            current_blocks = []
            continue

        if _is_table_line(line):
            flush_para()
            table_lines.append(line)
            continue

        if table_lines:
            flush_table()

        if not line.strip():
            flush_para()
        else:
            para_lines.append(line.rstrip())

    flush_para()
    flush_table()
    if current_blocks:
        sections.append((current_heading, current_blocks))

    result_chunks: list[str] = []

    for heading, blocks in sections:
        if not blocks:
            continue

        heading_overhead = (len(heading) + 2) if heading else 0
        max_body_chars = max(120, max_chars - heading_overhead)
        current_body = ""

        def flush_body() -> None:
            nonlocal current_body
            if current_body.strip():
                result_chunks.append(_join_with_heading(heading, current_body))
                current_body = ""

        for block_type, payload in blocks:
            if block_type == "table":
                table_text = "\n".join(ln.rstrip() for ln in payload if ln.strip())
                if current_body:
                    candidate = f"{current_body}\n\n{table_text}"
                    if len(_join_with_heading(heading, candidate)) <= max_chars:
                        current_body = candidate
                        continue
                    flush_body()

                if len(_join_with_heading(heading, table_text)) <= max_chars:
                    current_body = table_text
                else:
                    result_chunks.extend(_chunk_table_block(payload, heading, max_chars))
                continue

            # Regular paragraph block
            for para in _split_oversized_paragraph(payload, max_body_chars, effective_overlap):
                if not current_body:
                    current_body = para
                    continue
                candidate = f"{current_body}\n\n{para}"
                if len(candidate) <= max_body_chars:
                    current_body = candidate
                else:
                    prev_body = current_body
                    flush_body()
                    tail = _tail_overlap(prev_body, effective_overlap)
                    if tail and len(tail) + 2 + len(para) <= max_body_chars:
                        current_body = f"{tail}\n\n{para}"
                    else:
                        current_body = para

        flush_body()

    return [chunk for chunk in result_chunks if chunk.strip()]


def _normalize_ru_stem(token: str) -> str:
    clean = token.lower().replace("ё", "е").strip("-")
    if not clean:
        return ""
    # Do not strip digits or alphanumeric codes (e.g., ЗД-100, ДУ50)
    if any(ch.isdigit() for ch in clean):
        return clean
    if not re.search(r"[а-я]", clean):
        return clean
    if len(clean) <= 3:
        return clean

    for ending in _RU_ENDINGS:
        if clean.endswith(ending) and (len(clean) - len(ending)) >= 3:
            return clean[: -len(ending)]
    return clean


def _extract_codes(text: str) -> list[str]:
    codes: list[str] = []
    normalized = text.lower().replace("ё", "е")
    for match in _CODE_RE.finditer(normalized):
        code = match.group(0).strip("-_/")
        if code:
            codes.append(code)
    return codes


def _tokenize_stems(text: str) -> list[str]:
    normalized = text.lower().replace("ё", "е")
    stems: list[str] = []
    for raw in _TOKEN_RE.findall(normalized):
        if raw in _RUSSIAN_STOPWORDS:
            continue
        if len(raw) == 1 and not raw.isdigit():
            continue
        stem = _normalize_ru_stem(raw)
        if stem and stem not in _RUSSIAN_STOPWORDS:
            stems.append(stem)
    return stems


def _prefix_match(q_stem: str, c_stem: str) -> bool:
    if len(q_stem) < 4 or len(c_stem) < 4:
        return False
    if any(ch.isdigit() for ch in q_stem) or any(ch.isdigit() for ch in c_stem):
        return False
    min_len = min(len(q_stem), len(c_stem))
    prefix_len = 5 if min_len >= 5 else 4
    return q_stem[:prefix_len] == c_stem[:prefix_len]


async def ingest_document(
    conn: Any,
    organization_id: uuid.UUID | str,
    agent_id: uuid.UUID | str,
    source_name: str,
    text: str,
    replace_existing: bool = True,
) -> int:
    """Chunk and persist a document into PostgreSQL knowledge_chunks."""
    org_uuid = _to_uuid(organization_id)
    agent_uuid = _to_uuid(agent_id)

    if replace_existing:
        await conn.execute(
            """
            DELETE FROM knowledge_chunks
            WHERE organization_id = $1::uuid AND agent_id = $2::uuid AND source_name = $3
            """,
            org_uuid,
            agent_uuid,
            source_name,
        )

    chunks = chunk_document(text, source_name)
    for chunk in chunks:
        await conn.execute(
            """
            INSERT INTO knowledge_chunks (organization_id, agent_id, source_name, chunk_text)
            VALUES ($1::uuid, $2::uuid, $3, $4)
            """,
            org_uuid,
            agent_uuid,
            source_name,
            chunk,
        )
    return len(chunks)


async def list_knowledge_sources(
    conn: Any,
    organization_id: uuid.UUID | str,
    agent_id: uuid.UUID | str,
) -> list[dict[str, Any]]:
    """List distinct knowledge sources and chunk counts for an agent."""
    org_uuid = _to_uuid(organization_id)
    agent_uuid = _to_uuid(agent_id)
    rows = await conn.fetch(
        """
        SELECT
            source_name,
            COUNT(*)::int AS chunks_count,
            MAX(updated_at) AS updated_at
        FROM knowledge_chunks
        WHERE organization_id = $1::uuid AND agent_id = $2::uuid
        GROUP BY source_name
        ORDER BY source_name ASC
        """,
        org_uuid,
        agent_uuid,
    )
    results: list[dict[str, Any]] = []
    for row in rows:
        updated_at = row["updated_at"]
        updated_iso = (
            updated_at.isoformat() if hasattr(updated_at, "isoformat") else str(updated_at or "")
        )
        results.append(
            {
                "sourceName": str(row["source_name"]),
                "chunksCount": int(row["chunks_count"]),
                "updatedAt": updated_iso,
            }
        )
    return results


async def delete_knowledge_source(
    conn: Any,
    organization_id: uuid.UUID | str,
    agent_id: uuid.UUID | str,
    source_name: str,
) -> int:
    """Delete all chunks for a given source_name and return deleted row count."""
    org_uuid = _to_uuid(organization_id)
    agent_uuid = _to_uuid(agent_id)
    status = await conn.execute(
        """
        DELETE FROM knowledge_chunks
        WHERE organization_id = $1::uuid AND agent_id = $2::uuid AND source_name = $3
        """,
        org_uuid,
        agent_uuid,
        source_name,
    )
    if isinstance(status, int):
        return status
    if isinstance(status, str):
        parts = status.strip().split()
        if parts and parts[-1].isdigit():
            return int(parts[-1])
    return 0


async def load_all_agent_chunks(
    conn: Any,
    agent_id: uuid.UUID | str,
) -> list[dict[str, Any]]:
    """Fetch all knowledge chunks for an agent ordered by source_name and id."""
    agent_uuid = _to_uuid(agent_id)
    rows = await conn.fetch(
        """
        SELECT source_name, chunk_text
        FROM knowledge_chunks
        WHERE agent_id = $1::uuid
        ORDER BY source_name ASC, id ASC
        """,
        agent_uuid,
    )
    return [
        {"source_name": str(r["source_name"]), "chunk_text": str(r["chunk_text"])}
        for r in rows
    ]


async def search_knowledge(
    conn: Any,
    agent_id: uuid.UUID | str,
    query: str,
    top_k: int = 5,
    min_score: float = 0.0,
) -> list[dict[str, Any]]:
    """Rank knowledge chunks using Russian stem normalization, IDF weighting, and SKU boost."""
    if not query or not query.strip() or top_k <= 0:
        return []

    agent_uuid = _to_uuid(agent_id)
    rows = await conn.fetch(
        """
        SELECT source_name, chunk_text
        FROM knowledge_chunks
        WHERE agent_id = $1::uuid
        ORDER BY source_name ASC, id ASC
        """,
        agent_uuid,
    )
    if not rows:
        return []

    query_codes = list(dict.fromkeys(_extract_codes(query)))
    query_stems = list(dict.fromkeys(_tokenize_stems(query)))
    if not query_codes and not query_stems:
        return []

    chunk_entries: list[tuple[str, str, str, Counter[str], set[str]]] = []
    doc_freq: Counter[str] = Counter()

    for row in rows:
        source_name = str(row["source_name"])
        chunk_text = str(row["chunk_text"])
        lower_text = chunk_text.lower().replace("ё", "е")
        stems = _tokenize_stems(chunk_text)
        tf = Counter(stems)
        codes = set(_extract_codes(chunk_text))
        for unique_stem in tf.keys():
            doc_freq[unique_stem] += 1
        chunk_entries.append((source_name, chunk_text, lower_text, tf, codes))

    total_docs = len(chunk_entries)
    scored: list[tuple[float, int, str, str]] = []

    for idx, (source_name, chunk_text, lower_text, tf, chunk_codes) in enumerate(chunk_entries):
        score = 0.0
        matched_query_terms = 0
        compact_lower = lower_text.replace("-", "").replace("_", "")
        chunk_compact_codes = {c.replace("-", "").replace("_", "") for c in chunk_codes}

        # Strong boost for exact SKU / product code matches (e.g., ЗД-100, КШ-50, ДУ50)
        for q_code in query_codes:
            q_compact = q_code.replace("-", "").replace("_", "")
            if q_code in chunk_codes or re.search(
                rf"(?<![a-zа-яё0-9]){re.escape(q_code)}(?![a-zа-яё0-9])",
                lower_text,
            ):
                score += 8.0
                matched_query_terms += 1
            elif q_compact and (q_compact in chunk_compact_codes or q_compact in compact_lower):
                score += 5.0
                matched_query_terms += 1

        # IDF-weighted stem + prefix matching
        for q_stem in query_stems:
            exact_tf = tf.get(q_stem, 0)
            if exact_tf > 0:
                df = doc_freq.get(q_stem, 1)
                idf = math.log((total_docs + 1.0) / (df + 0.5)) + 1.0
                tf_weight = exact_tf / (exact_tf + 1.2)
                score += idf * tf_weight * 2.0
                matched_query_terms += 1
                continue

            # Prefix fallback for Russian morphological variants (4+ chars)
            best_prefix_score = 0.0
            for c_stem, c_tf in tf.items():
                if _prefix_match(q_stem, c_stem):
                    df = doc_freq.get(c_stem, 1)
                    idf = math.log((total_docs + 1.0) / (df + 0.5)) + 1.0
                    tf_weight = c_tf / (c_tf + 1.2)
                    candidate_score = idf * tf_weight * 1.3
                    if candidate_score > best_prefix_score:
                        best_prefix_score = candidate_score
            if best_prefix_score > 0.0:
                score += best_prefix_score
                matched_query_terms += 1

        if score <= 0.0:
            continue

        total_query_terms = len(query_stems) + len(query_codes)
        if total_query_terms > 1 and matched_query_terms > 1:
            score += 1.5 * (matched_query_terms / total_query_terms)

        if score < min_score:
            continue

        scored.append((score, idx, source_name, chunk_text))

    if not scored:
        return []

    scored.sort(key=lambda item: (-item[0], item[2], item[1]))
    return [
        {
            "source_name": source_name,
            "chunk_text": chunk_text,
            "score": round(score, 4),
        }
        for score, _idx, source_name, chunk_text in scored[:top_k]
    ]


def format_rag_context(chunks: list[dict[str, Any]]) -> tuple[str, list[str]]:
    """Format retrieved chunks for LLM prompt injection and collect unique source names."""
    if not chunks:
        return "", []

    blocks: list[str] = []
    sources: list[str] = []
    seen: set[str] = set()

    for chunk in chunks:
        source_name = str(chunk.get("source_name") or "").strip()
        chunk_text = str(chunk.get("chunk_text") or "").strip()
        if not chunk_text:
            continue
        label = source_name or "База знаний"
        blocks.append(f"[Источник: {label}]\n{chunk_text}")
        if source_name and source_name not in seen:
            seen.add(source_name)
            sources.append(source_name)

    return "\n\n".join(blocks), sources
