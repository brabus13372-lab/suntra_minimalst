from __future__ import annotations

import asyncio
import sys
from collections.abc import AsyncIterator
from pathlib import Path

import httpx
import pytest

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import get_settings  # noqa: E402
from app.db import close_db_pool, init_db_pool  # noqa: E402
from app.main import app  # noqa: E402
from app.security import brute_force_guard  # noqa: E402
from app.seed import apply_migrations, seed_database  # noqa: E402


async def make_client() -> httpx.AsyncClient:
    """Create an isolated httpx.AsyncClient bound to the FastAPI ASGI app."""
    transport = httpx.ASGITransport(app=app)
    return httpx.AsyncClient(transport=transport, base_url="http://testserver")


async def _bootstrap_database() -> None:
    settings = get_settings()
    await apply_migrations(settings.database_admin_url)
    await seed_database(settings.database_admin_url)


@pytest.fixture(scope="session", autouse=True)
def migrated_and_seeded_db() -> None:
    """Apply SQL migrations and seed baseline organizations/users once per test session."""
    asyncio.run(_bootstrap_database())


@pytest.fixture(autouse=True)
async def db_pool_lifecycle() -> AsyncIterator[None]:
    """Initialize and cleanly tear down the asyncpg pool inside each test's event loop."""
    await init_db_pool()
    try:
        yield
    finally:
        await close_db_pool()


@pytest.fixture(autouse=True)
async def reset_brute_force_guard() -> AsyncIterator[None]:
    """Clear in-memory/Redis brute-force counters before and after every test."""
    await brute_force_guard.clear_all()
    try:
        yield
    finally:
        await brute_force_guard.clear_all()
