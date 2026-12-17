from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.db import check_db_health, close_db_pool, init_db_pool
from app.deps import maybe_await
from app.llm_gateway import llm_gateway
from app.pii import get_ner_engine
from app.routers import auth, ops, portal, webhooks
from app.security import brute_force_guard


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    await init_db_pool()
    try:
        yield
    finally:
        await close_db_pool()


settings = get_settings()

app = FastAPI(
    title="Suntra Platform API",
    version="0.3.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(portal.router)
app.include_router(ops.router)
app.include_router(webhooks.router)


@app.get("/api/v1/health")
async def health_check() -> dict[str, Any]:
    db_info = await maybe_await(check_db_health())
    await maybe_await(brute_force_guard.check_locked("__health__"))
    redis_info = await maybe_await(brute_force_guard.redis_status())
    return {
        "status": "ok",
        "database": db_info,
        "redis": redis_info,
        "llmMode": llm_gateway.effective_mode(),
        "nerEngine": get_ner_engine(),
    }
