from __future__ import annotations

import argparse
import asyncio
import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.db import admin_conn, close_db_pool, init_db_pool  # noqa: E402
from app.rag import ingest_document  # noqa: E402


def _parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Ingest markdown/text knowledge base documents into PostgreSQL knowledge_chunks."
    )
    parser.add_argument(
        "--dir",
        default="../test_docs",
        help="Directory containing knowledge documents (*.md, *.txt). Default: ../test_docs",
    )
    parser.add_argument(
        "--org-slug",
        default="sales-b2b",
        help="Target organization slug. Default: sales-b2b",
    )
    parser.add_argument(
        "--clear",
        action="store_true",
        help="Delete existing knowledge_chunks for the target organization & agent before ingesting.",
    )
    return parser.parse_args()


def _collect_doc_files(docs_dir: Path) -> list[Path]:
    if not docs_dir.exists() or not docs_dir.is_dir():
        raise FileNotFoundError(f"Documents directory not found: {docs_dir}")

    return sorted(
        [
            p
            for p in docs_dir.iterdir()
            if p.is_file()
            and p.suffix.lower() in {".md", ".txt"}
            and not p.name.startswith("QA_")
            and not p.name.upper().startswith("README")
        ],
        key=lambda p: p.name.lower(),
    )


async def _run(docs_dir: Path, org_slug: str, clear: bool) -> int:
    files = _collect_doc_files(docs_dir)
    if not files:
        print(f"No ingestible *.md / *.txt files found in {docs_dir}")
        return 0

    await init_db_pool()
    try:
        results: list[tuple[str, int, int]] = []
        async with admin_conn() as conn:
            org_row = await conn.fetchrow(
                "SELECT id, name FROM organizations WHERE slug = $1 LIMIT 1",
                org_slug,
            )
            if org_row is None:
                raise RuntimeError(f"Organization with slug {org_slug!r} not found")

            org_id = org_row["id"]
            org_name = str(org_row["name"])

            agent_row = await conn.fetchrow(
                """
                SELECT id, name
                FROM agents
                WHERE organization_id = $1::uuid
                ORDER BY created_at ASC
                LIMIT 1
                """,
                org_id,
            )
            if agent_row is None:
                raise RuntimeError(f"No agent found for organization {org_slug!r}")

            agent_id = agent_row["id"]
            agent_name = str(agent_row["name"])

            if clear:
                deleted_tag = await conn.execute(
                    """
                    DELETE FROM knowledge_chunks
                    WHERE organization_id = $1::uuid AND agent_id = $2::uuid
                    """,
                    org_id,
                    agent_id,
                )
                print(f"Cleared existing chunks ({deleted_tag})")

            for path in files:
                content = path.read_text(encoding="utf-8").strip()
                if not content:
                    continue
                chunks_count = await ingest_document(
                    conn,
                    org_id,
                    agent_id,
                    path.name,
                    content,
                    replace_existing=True,
                )
                results.append((path.name, len(content), chunks_count))

        print(f"\nKnowledge ingestion complete for {org_name} ({org_slug}) -> {agent_name}")
        print("-" * 72)
        print(f"{'Document':<42} {'Chars':>10} {'Chunks':>10}")
        print("-" * 72)
        total_chunks = 0
        for name, chars, chunks in results:
            total_chunks += chunks
            print(f"{name:<42} {chars:>10} {chunks:>10}")
        print("-" * 72)
        print(f"{'TOTAL (' + str(len(results)) + ' files)':<42} {'':>10} {total_chunks:>10}")
        return 0
    finally:
        await close_db_pool()


def main() -> None:
    args = _parse_args()
    docs_dir = Path(args.dir).resolve()
    exit_code = asyncio.run(_run(docs_dir, args.org_slug, bool(args.clear)))
    raise SystemExit(exit_code)


if __name__ == "__main__":
    main()
