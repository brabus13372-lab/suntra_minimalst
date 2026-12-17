from __future__ import annotations

import asyncio
import base64
import hashlib
import math
import os
import secrets
import time
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import bcrypt
import jwt
import redis.asyncio as aioredis
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from fastapi import Response
from redis.exceptions import RedisError

from app.config import get_settings

ACCESS_COOKIE_NAME = "suntra_access_token"
REFRESH_COOKIE_NAME = "suntra_refresh_token"

_NONCE_SIZE = 12


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def _b64url_decode(encoded: str) -> bytes:
    padding = "=" * (-len(encoded) % 4)
    return base64.urlsafe_b64decode(encoded + padding)


def _aes_key() -> bytes:
    settings = get_settings()
    return hashlib.sha256(settings.credential_encryption_key.encode("utf-8")).digest()


def hash_password(password: str) -> str:
    """Hash a plaintext password using bcrypt."""
    hashed = bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt())
    return hashed.decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    """Verify a plaintext password against a stored bcrypt hash."""
    if not password or not password_hash:
        return False
    try:
        return bcrypt.checkpw(
            password.encode("utf-8"),
            password_hash.encode("utf-8"),
        )
    except (ValueError, TypeError):
        return False


def encrypt_secret(plaintext: str) -> str:
    """Encrypt a secret string using AES-256-GCM and return a versioned token."""
    nonce = os.urandom(_NONCE_SIZE)
    aesgcm = AESGCM(_aes_key())
    ciphertext = aesgcm.encrypt(nonce, plaintext.encode("utf-8"), None)
    return f"v1:{_b64url_encode(nonce)}:{_b64url_encode(ciphertext)}"


def decrypt_secret(token: str) -> str:
    """Decrypt a versioned AES-256-GCM secret token back into plaintext."""
    parts = token.split(":")
    if len(parts) != 3 or parts[0] != "v1":
        raise ValueError("Unsupported encrypted secret format")

    nonce = _b64url_decode(parts[1])
    if len(nonce) != _NONCE_SIZE:
        raise ValueError("Invalid AES-GCM nonce length")

    ciphertext = _b64url_decode(parts[2])
    aesgcm = AESGCM(_aes_key())
    plaintext_bytes = aesgcm.decrypt(nonce, ciphertext, None)
    return plaintext_bytes.decode("utf-8")


def create_access_token(payload: dict[str, Any]) -> str:
    """Create a signed JWT access token with exp, iat, and jti claims."""
    settings = get_settings()
    now = datetime.now(UTC)
    exp = now + timedelta(minutes=settings.jwt_access_ttl_minutes)
    claims: dict[str, Any] = {
        **payload,
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
        "jti": str(uuid.uuid4()),
    }
    return jwt.encode(claims, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> dict[str, Any]:
    """Verify and decode a JWT access token."""
    settings = get_settings()
    decoded = jwt.decode(
        token,
        settings.jwt_secret,
        algorithms=[settings.jwt_algorithm],
    )
    return dict(decoded)


def create_refresh_token() -> str:
    """Generate a high-entropy URL-safe refresh token."""
    return secrets.token_urlsafe(48)


def hash_token(raw: str) -> str:
    """Hash a raw token with SHA-256 for safe database storage."""
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def set_auth_cookies(response: Response, access_token: str, refresh_token: str) -> None:
    """Attach HTTP-only authentication cookies to a FastAPI response."""
    settings = get_settings()
    response.set_cookie(
        key=ACCESS_COOKIE_NAME,
        value=access_token,
        max_age=settings.jwt_access_ttl_minutes * 60,
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
        path="/",
    )
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=refresh_token,
        max_age=settings.jwt_refresh_ttl_days * 86400,
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
        path="/",
    )


def clear_auth_cookies(response: Response) -> None:
    """Clear authentication cookies from a FastAPI response."""
    settings = get_settings()
    for cookie_name in (ACCESS_COOKIE_NAME, REFRESH_COOKIE_NAME):
        response.delete_cookie(
            key=cookie_name,
            httponly=True,
            samesite="lax",
            secure=settings.cookie_secure,
            path="/",
        )


class BruteForceGuard:
    """Async sliding-window login brute-force guard with Redis and in-memory fallback."""

    def __init__(self) -> None:
        self._lock = asyncio.Lock()
        self._key_locks: dict[str, asyncio.Lock] = {}
        self._attempts: dict[str, list[float]] = {}
        self._locked_until: dict[str, float] = {}
        self._redis_client: aioredis.Redis | None = None
        self._redis_url_cached: str = ""
        self._redis_connected: bool = False

    def key_lock(self, key: str) -> asyncio.Lock:
        """Return a per-key asyncio.Lock to serialize concurrent login checks for the same key."""
        if len(self._key_locks) > 4096:
            stale = [k for k, lk in self._key_locks.items() if k != key and not lk.locked()]
            for k in stale:
                self._key_locks.pop(k, None)
        return self._key_locks.setdefault(key, asyncio.Lock())

    def redis_status(self) -> str:
        """Return whether Redis is connected or using in-memory fallback."""
        settings = get_settings()
        if not settings.redis_url:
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

    def _lock_key(self, key: str) -> str:
        return f"suntra:bf:lock:{key}"

    def _fail_key(self, key: str) -> str:
        return f"suntra:bf:fail:{key}"

    async def check_locked(self, key: str) -> int:
        """Return remaining lockout duration in seconds, or 0 if not locked."""
        client = await self._get_redis()
        if client is not None:
            try:
                ttl = await client.ttl(self._lock_key(key))
                return int(ttl) if ttl and ttl > 0 else 0
            except (RedisError, OSError):
                self._redis_connected = False

        now = time.monotonic()
        async with self._lock:
            until = self._locked_until.get(key)
            if until is None:
                return 0
            if until <= now:
                self._locked_until.pop(key, None)
                return 0
            return max(1, int(math.ceil(until - now)))

    async def record_failure(self, key: str) -> tuple[bool, int]:
        """Record a failed attempt and return (is_locked, lockout_remaining_seconds)."""
        settings = get_settings()
        max_attempts = settings.brute_force_max_attempts
        window_seconds = settings.brute_force_window_seconds
        lockout_seconds = settings.brute_force_lockout_seconds

        client = await self._get_redis()
        if client is not None:
            try:
                lock_k = self._lock_key(key)
                existing_ttl = await client.ttl(lock_k)
                if existing_ttl and existing_ttl > 0:
                    return True, int(existing_ttl)

                fail_k = self._fail_key(key)
                now_ts = time.time()
                member = f"{now_ts}:{secrets.token_hex(4)}"
                pipe = client.pipeline()
                pipe.zremrangebyscore(fail_k, 0, now_ts - window_seconds)
                pipe.zadd(fail_k, {member: now_ts})
                pipe.zcard(fail_k)
                pipe.expire(fail_k, max(window_seconds, lockout_seconds))
                results = await pipe.execute()
                count = int(results[2])
                if count >= max_attempts:
                    await client.setex(lock_k, lockout_seconds, "1")
                    await client.delete(fail_k)
                    return True, lockout_seconds
                return False, 0
            except (RedisError, OSError):
                self._redis_connected = False

        now = time.monotonic()
        async with self._lock:
            until = self._locked_until.get(key)
            if until is not None and until > now:
                return True, max(1, int(math.ceil(until - now)))
            self._locked_until.pop(key, None)

            cutoff = now - window_seconds
            recent = [ts for ts in self._attempts.get(key, []) if ts > cutoff]
            recent.append(now)

            if len(recent) >= max_attempts:
                self._locked_until[key] = now + lockout_seconds
                self._attempts.pop(key, None)
                return True, lockout_seconds

            self._attempts[key] = recent
            return False, 0

    async def reset(self, key: str) -> None:
        """Reset failure counter and lockout state for a single key."""
        client = await self._get_redis()
        if client is not None:
            try:
                await client.delete(self._lock_key(key), self._fail_key(key))
            except (RedisError, OSError):
                self._redis_connected = False

        async with self._lock:
            self._attempts.pop(key, None)
            self._locked_until.pop(key, None)

    async def clear_all(self) -> None:
        """Clear all tracked failures and lockouts (primarily for tests)."""
        client = await self._get_redis()
        if client is not None:
            try:
                keys = [k async for k in client.scan_iter(match="suntra:bf:*")]
                if keys:
                    await client.delete(*keys)
            except (RedisError, OSError):
                self._redis_connected = False

        async with self._lock:
            self._attempts.clear()
            self._locked_until.clear()
        stale = [k for k, lk in self._key_locks.items() if not lk.locked()]
        for k in stale:
            self._key_locks.pop(k, None)


brute_force_guard = BruteForceGuard()
