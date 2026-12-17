from __future__ import annotations

import asyncio
import json
import time

import redis.asyncio as aioredis
from cryptography.exceptions import InvalidTag
from redis.exceptions import RedisError

from app.config import get_settings
from app.pii import get_ner_engine, mask_russian_pii, restore_pii_tokens
from app.security import decrypt_secret, encrypt_secret


class PiiVault:
    """Tenant- and chat-scoped encrypted PII token vault with Redis and in-memory TTL fallback."""

    def __init__(self) -> None:
        self._lock = asyncio.Lock()
        self._key_locks: dict[str, asyncio.Lock] = {}
        self._memory_store: dict[str, tuple[str, float]] = {}
        self._redis_client: aioredis.Redis | None = None
        self._redis_url_cached: str = ""
        self._redis_connected: bool = False

    def _vault_key(self, org_id: str, chat_id: str) -> str:
        return f"suntra:pii:{org_id}:{chat_id}"

    def _key_lock(self, key: str) -> asyncio.Lock:
        if len(self._key_locks) > 4096:
            stale = [k for k, lk in self._key_locks.items() if k != key and not lk.locked()]
            for k in stale:
                self._key_locks.pop(k, None)
        return self._key_locks.setdefault(key, asyncio.Lock())

    def redis_status(self) -> str:
        """Return whether Redis is connected or using in-memory fallback."""
        settings = get_settings()
        if not settings.redis_url.strip():
            return "memory-fallback"
        return "connected" if self._redis_connected else "memory-fallback"

    async def _get_redis(self) -> aioredis.Redis | None:
        settings = get_settings()
        redis_url = settings.redis_url.strip()
        if not redis_url:
            self._redis_connected = False
            return None

        if self._redis_client is None or self._redis_url_cached != redis_url:
            if self._redis_client is not None:
                try:
                    await self._redis_client.aclose()
                except Exception:
                    pass
            self._redis_client = aioredis.from_url(
                redis_url,
                decode_responses=True,
                socket_connect_timeout=1.5,
                socket_timeout=1.5,
            )
            self._redis_url_cached = redis_url

        try:
            await self._redis_client.ping()
            self._redis_connected = True
            return self._redis_client
        except (RedisError, OSError):
            self._redis_connected = False
            return None

    def _decode_mapping(self, encrypted_blob: str | None) -> dict[str, str]:
        if not encrypted_blob:
            return {}
        try:
            decrypted = decrypt_secret(encrypted_blob)
            parsed = json.loads(decrypted)
            if not isinstance(parsed, dict):
                return {}
            return {str(k): str(v) for k, v in parsed.items()}
        except (InvalidTag, ValueError, json.JSONDecodeError, TypeError):
            return {}

    def _prune_expired_memory_locked(self, now: float) -> None:
        expired = [k for k, (_, exp) in self._memory_store.items() if exp <= now]
        for k in expired:
            self._memory_store.pop(k, None)

    async def _read_mapping_unlocked(self, key: str) -> dict[str, str]:
        client = await self._get_redis()
        if client is not None:
            try:
                raw = await client.get(key)
                return self._decode_mapping(raw)
            except (RedisError, OSError):
                self._redis_connected = False

        now = time.monotonic()
        async with self._lock:
            self._prune_expired_memory_locked(now)
            entry = self._memory_store.get(key)
            if entry is None:
                return {}
            encrypted_blob, expires_at = entry
            if expires_at <= now:
                self._memory_store.pop(key, None)
                return {}
            return self._decode_mapping(encrypted_blob)

    async def _write_mapping_unlocked(self, key: str, mapping: dict[str, str]) -> None:
        ttl = max(1, int(get_settings().pii_vault_ttl_seconds))
        encrypted_blob = encrypt_secret(json.dumps(mapping, ensure_ascii=False))

        client = await self._get_redis()
        if client is not None:
            try:
                await client.setex(key, ttl, encrypted_blob)
                return
            except (RedisError, OSError):
                self._redis_connected = False

        now = time.monotonic()
        async with self._lock:
            self._prune_expired_memory_locked(now)
            self._memory_store[key] = (encrypted_blob, now + ttl)

    async def redact_and_store(
        self,
        org_id: str,
        chat_id: str,
        text: str,
    ) -> tuple[str, list[dict[str, str]], str]:
        """Mask PII in text, store encrypted token mapping for (org_id, chat_id), and return NER engine."""
        redacted_text, replacements = mask_russian_pii(text)
        engine = get_ner_engine()
        if not replacements:
            return redacted_text, replacements, engine

        key = self._vault_key(org_id, chat_id)
        new_entries = {item["token"]: item["original"] for item in replacements}

        async with self._key_lock(key):
            existing = await self._read_mapping_unlocked(key)
            merged = {**existing, **new_entries}
            await self._write_mapping_unlocked(key, merged)

        return redacted_text, replacements, engine

    async def get_mapping(self, org_id: str, chat_id: str) -> dict[str, str]:
        """Return decrypted {token: original} mapping strictly scoped to (org_id, chat_id)."""
        key = self._vault_key(org_id, chat_id)
        return await self._read_mapping_unlocked(key)

    async def restore(self, org_id: str, chat_id: str, text: str) -> str:
        """Restore masked PII tokens in text using the mapping stored for (org_id, chat_id)."""
        mapping = await self.get_mapping(org_id, chat_id)
        return restore_pii_tokens(text, mapping)

    async def clear_all(self) -> None:
        """Clear all stored PII vault keys in Redis and in-memory fallback (for tests)."""
        client = await self._get_redis()
        if client is not None:
            try:
                keys = [k async for k in client.scan_iter(match="suntra:pii:*")]
                if keys:
                    await client.delete(*keys)
            except (RedisError, OSError):
                self._redis_connected = False

        async with self._lock:
            self._memory_store.clear()
        stale = [k for k, lk in self._key_locks.items() if not lk.locked()]
        for k in stale:
            self._key_locks.pop(k, None)


pii_vault = PiiVault()
