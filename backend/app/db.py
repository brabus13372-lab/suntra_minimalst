from __future__ import annotations

import json
from contextlib import asynccontextmanager
from typing import AsyncIterator

import asyncpg

from app.config import get_settings

_pool: asyncpg.Pool | None = None


def _json_dumps(value: object) -> str:
    return json.dumps(value, ensure_ascii=False)


async def _init_conn(conn: asyncpg.Connection) -> None:
    """Configure JSON/JSONB codecs on every pool connection."""
    await conn.set_type_codec(
        "jsonb",
        encoder=_json_dumps,
        decoder=json.loads,
        schema="pg_catalog",
    )
    await conn.set_type_codec(
        "json",
        encoder=_json_dumps,
        decoder=json.loads,
        schema="pg_catalog",
    )


async def init_db_pool() -> asyncpg.Pool:
    """Initialize the shared asyncpg connection pool."""
    global _pool
    if _pool is not None:
        return _pool

    settings = get_settings()
    _pool = await asyncpg.create_pool(
        dsn=settings.database_url,
        min_size=settings.db_pool_min_size,
        max_size=settings.db_pool_max_size,
        init=_init_conn,
    )
    return _pool


async def close_db_pool() -> None:
    """Close the shared asyncpg connection pool cleanly."""
    global _pool
    if _pool is not None:
        await _pool.close()
        _pool = None


def get_pool() -> asyncpg.Pool:
    """Return the active asyncpg connection pool or raise if uninitialized."""
    if _pool is None:
        raise RuntimeError("Database pool is not initialized")
    return _pool


@asynccontextmanager
async def tenant_conn(org_id: str) -> AsyncIterator[asyncpg.Connection]:
    """Yield a transaction-scoped connection bound to a single tenant via RLS."""
    pool = get_pool()
    async with pool.acquire() as conn:
        async with conn.transaction():
            await conn.execute("SELECT set_config('app.bypass_rls', 'off', true)")
            await conn.execute("SELECT set_config('app.org_id', $1, true)", str(org_id))
            yield conn


@asynccontextmanager
async def admin_conn() -> AsyncIterator[asyncpg.Connection]:
    """Yield a transaction-scoped connection with RLS bypass enabled for platform/auth tasks."""
    pool = get_pool()
    async with pool.acquire() as conn:
        async with conn.transaction():
            await conn.execute("SELECT set_config('app.bypass_rls', 'on', true)")
            await conn.execute("SELECT set_config('app.org_id', '', true)")
            yield conn


async def check_db_health() -> dict[str, object]:
    """Verify database connectivity and inspect the active PostgreSQL role."""
    async with admin_conn() as conn:
        row = await conn.fetchrow(
            """
            SELECT
                current_user AS current_user,
                current_setting('server_version') AS server_version,
                (SELECT rolbypassrls FROM pg_roles WHERE rolname = current_user) AS rolbypassrls
            """
        )
    if row is None:
        return {
            "ok": False,
            "current_user": None,
            "server_version": None,
            "rolbypassrls": False,
        }
    return {
        "ok": True,
        "current_user": str(row["current_user"]),
        "server_version": str(row["server_version"]),
        "rolbypassrls": bool(row["rolbypassrls"]),
    }
