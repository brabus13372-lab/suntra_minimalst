from __future__ import annotations

import inspect
import json
from dataclasses import dataclass
from typing import Any

from fastapi import Depends, HTTPException, Request, status

from app.schemas import PortalProfileCode, PortalUserRole
from app.security import ACCESS_COOKIE_NAME, decode_access_token


@dataclass(slots=True)
class CurrentUser:
    user_id: str
    organization_id: str
    email: str
    full_name: str
    role: PortalUserRole
    role_label: str
    organization_name: str
    contract_number: str
    profile_code: PortalProfileCode
    is_demo: bool


def normalize_profile_code(code: str | None) -> PortalProfileCode:
    """Map database profile_code to a valid PortalProfileCode literal."""
    if code == "support-ru":
        return "support-ru"
    return "sales-b2b"


def parse_jsonb(value: Any, default: Any) -> Any:
    """Safely normalize asyncpg jsonb values whether decoded or stringified."""
    if value is None:
        return default
    if isinstance(value, str):
        try:
            parsed = json.loads(value)
        except json.JSONDecodeError:
            return default
        return parsed if parsed is not None else default
    return value


async def maybe_await(value: Any) -> Any:
    """Await value if it is awaitable, otherwise return as-is."""
    if inspect.isawaitable(value):
        return await value
    return value


def get_client_ip(request: Request) -> str:
    """Extract caller IP from X-Forwarded-For or client socket."""
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        first_ip = forwarded.split(",")[0].strip()
        if first_ip:
            return first_ip
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def extract_access_token(request: Request) -> str | None:
    """Read JWT access token from httpOnly cookie or Authorization Bearer header."""
    cookie_token = request.cookies.get(ACCESS_COOKIE_NAME)
    if cookie_token:
        return cookie_token

    auth_header = request.headers.get("authorization")
    if auth_header:
        scheme, _, token = auth_header.partition(" ")
        if scheme.lower() == "bearer" and token.strip():
            return token.strip()
    return None


def current_user_from_payload(payload: dict[str, Any]) -> CurrentUser:
    """Build CurrentUser from a decoded JWT payload."""
    user_id = str(payload.get("sub") or payload.get("user_id") or "").strip()
    org_id = str(payload.get("org_id") or payload.get("organization_id") or "").strip()
    email = str(payload.get("email") or "").strip()
    if not user_id or not org_id or not email:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token payload",
        )

    raw_role = str(payload.get("role") or "client_viewer")
    valid_roles: tuple[PortalUserRole, ...] = (
        "client_owner",
        "client_operator",
        "client_viewer",
        "suntra_admin",
    )
    role: PortalUserRole = raw_role if raw_role in valid_roles else "client_viewer"  # type: ignore[assignment]

    return CurrentUser(
        user_id=user_id,
        organization_id=org_id,
        email=email,
        full_name=str(payload.get("full_name") or email),
        role=role,
        role_label=str(payload.get("role_label") or role),
        organization_name=str(payload.get("org_name") or payload.get("organization_name") or ""),
        contract_number=str(payload.get("contract_number") or ""),
        profile_code=normalize_profile_code(payload.get("profile_code")),
        is_demo=bool(payload.get("is_demo", False)),
    )


def get_current_user(request: Request) -> CurrentUser:
    """FastAPI dependency that authenticates the caller via cookie or Bearer JWT."""
    token = extract_access_token(request)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )
    try:
        payload = decode_access_token(token)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token",
        ) from exc

    return current_user_from_payload(payload)


def require_suntra_admin(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
    """Restrict endpoint access to Suntra platform administrators."""
    if user.role != "suntra_admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Suntra admin access required",
        )
    return user
