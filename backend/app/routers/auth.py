from __future__ import annotations

import ipaddress
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status

from app.config import get_settings
from app.db import admin_conn
from app.deps import (
    CurrentUser,
    extract_access_token,
    get_client_ip,
    get_current_user,
    maybe_await,
    normalize_profile_code,
)
from app.schemas import (
    AcceptInviteRequest,
    DemoLoginRequest,
    LoginRequest,
    PortalSessionResponse,
    PortalUserRole,
    SwitchProfileRequest,
)
from app.security import (
    REFRESH_COOKIE_NAME,
    brute_force_guard,
    clear_auth_cookies,
    create_access_token,
    create_refresh_token,
    decode_access_token,
    hash_password,
    hash_token,
    set_auth_cookies,
    verify_password,
)

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])

ROLE_LABELS: dict[PortalUserRole, str] = {
    "client_owner": "Владелец контура",
    "client_operator": "Оператор контура",
    "client_viewer": "Наблюдатель",
    "suntra_admin": "Администратор Suntra",
}


def _db_ip(ip: str) -> str | None:
    try:
        ipaddress.ip_address(ip)
        return ip
    except ValueError:
        return None


def _to_session_response(user: CurrentUser) -> PortalSessionResponse:
    return PortalSessionResponse(
        authenticated=True,
        email=user.email,
        userName=user.full_name,
        roleLabel=user.role_label,
        role=user.role,
        organizationId=user.organization_id,
        organizationName=user.organization_name,
        contractNumber=user.contract_number,
        activeProfileId=user.profile_code,
        isDemo=user.is_demo,
        apiMode="api",
    )


def _build_token_payload(user: CurrentUser) -> dict[str, Any]:
    return {
        "sub": user.user_id,
        "org_id": user.organization_id,
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role,
        "role_label": user.role_label,
        "org_name": user.organization_name,
        "contract_number": user.contract_number,
        "profile_code": user.profile_code,
        "is_demo": user.is_demo,
    }


def _user_from_row(row: Any, *, is_demo: bool) -> CurrentUser:
    raw_role = str(row["role"])
    role: PortalUserRole = raw_role if raw_role in ROLE_LABELS else "client_viewer"  # type: ignore[assignment]
    return CurrentUser(
        user_id=str(row["id"]),
        organization_id=str(row["organization_id"]),
        email=str(row["email"]),
        full_name=str(row["full_name"]),
        role=role,
        role_label=str(row["role_label"] or ROLE_LABELS[role]),
        organization_name=str(row["organization_name"]),
        contract_number=str(row["contract_number"]),
        profile_code=normalize_profile_code(row["profile_code"]),
        is_demo=is_demo,
    )


async def _issue_tokens_and_cookies(
    conn: Any,
    response: Response,
    user: CurrentUser,
) -> PortalSessionResponse:
    settings = get_settings()
    access_token = create_access_token(_build_token_payload(user))
    raw_refresh = create_refresh_token()
    token_hash = hash_token(raw_refresh)
    expires_at = datetime.now(timezone.utc) + timedelta(days=settings.jwt_refresh_ttl_days)

    await conn.execute(
        """
        INSERT INTO refresh_tokens (user_id, organization_id, token_hash, expires_at)
        VALUES ($1::uuid, $2::uuid, $3, $4)
        """,
        uuid.UUID(user.user_id),
        uuid.UUID(user.organization_id),
        token_hash,
        expires_at,
    )
    set_auth_cookies(response, access_token, raw_refresh)
    return _to_session_response(user)


async def _insert_audit(
    conn: Any,
    *,
    organization_id: str,
    actor_type: str,
    actor_id: str,
    action: str,
    target_id: str | None,
    ip_address: str,
    metadata: dict[str, Any],
) -> None:
    await conn.execute(
        """
        INSERT INTO audit_logs (
            organization_id, actor_type, actor_id, action, target_id, ip_address, metadata_json
        )
        VALUES ($1::uuid, $2, $3, $4, $5, $6, $7::jsonb)
        """,
        uuid.UUID(organization_id),
        actor_type,
        actor_id,
        action,
        target_id,
        _db_ip(ip_address),
        metadata,
    )


async def _check_brute_force(bf_key: str) -> None:
    settings = get_settings()
    lock_res = await maybe_await(brute_force_guard.check_locked(bf_key))
    if isinstance(lock_res, tuple):
        is_locked, retry_after = bool(lock_res[0]), int(lock_res[1])
    elif isinstance(lock_res, bool):
        is_locked, retry_after = lock_res, settings.brute_force_lockout_seconds
    elif isinstance(lock_res, (int, float)):
        is_locked, retry_after = lock_res > 0, int(lock_res)
    else:
        is_locked, retry_after = bool(lock_res), settings.brute_force_lockout_seconds

    if is_locked:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many failed login attempts. Please try again later.",
            headers={"Retry-After": str(max(1, retry_after))},
        )


@router.post("/login", response_model=PortalSessionResponse)
async def login(
    body: LoginRequest,
    request: Request,
    response: Response,
) -> PortalSessionResponse:
    email = body.email.strip().lower()
    ip = get_client_ip(request)
    bf_key = f"{ip}:{email}"

    async with brute_force_guard.key_lock(bf_key):
        await _check_brute_force(bf_key)

        async with admin_conn() as conn:
            row = await conn.fetchrow(
                """
                SELECT
                    u.id, u.organization_id, u.email, u.password_hash, u.full_name, u.role, u.role_label,
                    o.name AS organization_name, o.contract_number,
                    COALESCE(
                        (SELECT a.profile_code FROM agents a WHERE a.organization_id = o.id ORDER BY a.created_at ASC LIMIT 1),
                        'sales-b2b'
                    ) AS profile_code
                FROM users u
                JOIN organizations o ON o.id = u.organization_id
                WHERE lower(u.email) = $1
                LIMIT 1
                """,
                email,
            )

            if row is None or not verify_password(body.password, str(row["password_hash"])):
                await maybe_await(brute_force_guard.record_failure(bf_key))
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid email or password",
                )

            await maybe_await(brute_force_guard.reset(bf_key))
            user = _user_from_row(row, is_demo=False)

            await conn.execute(
                "UPDATE users SET last_login_at = now() WHERE id = $1::uuid",
                row["id"],
            )
            await _insert_audit(
                conn,
                organization_id=user.organization_id,
                actor_type="user",
                actor_id=user.email,
                action="auth.login",
                target_id=user.user_id,
                ip_address=ip,
                metadata={"role": user.role, "isDemo": False},
            )
            return await _issue_tokens_and_cookies(conn, response, user)


@router.post("/demo-login", response_model=PortalSessionResponse)
async def demo_login(
    body: DemoLoginRequest,
    request: Request,
    response: Response,
) -> PortalSessionResponse:
    settings = get_settings()
    if not settings.enable_demo_login:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Demo login is disabled",
        )

    ip = get_client_ip(request)
    async with admin_conn() as conn:
        row = await conn.fetchrow(
            """
            SELECT
                u.id, u.organization_id, u.email, u.full_name, u.role, u.role_label,
                o.name AS organization_name, o.contract_number,
                COALESCE(
                    (SELECT a.profile_code FROM agents a WHERE a.organization_id = o.id ORDER BY a.created_at ASC LIMIT 1),
                    o.slug
                ) AS profile_code
            FROM organizations o
            JOIN users u ON u.organization_id = o.id
            WHERE o.slug = $1 AND u.role = 'client_owner'
            ORDER BY u.created_at ASC
            LIMIT 1
            """,
            body.profileId,
        )
        if row is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Demo organization profile not found",
            )

        user = _user_from_row(row, is_demo=True)
        async with conn.transaction():
            await _insert_audit(
                conn,
                organization_id=user.organization_id,
                actor_type="user",
                actor_id=user.email,
                action="auth.demo_login",
                target_id=user.user_id,
                ip_address=ip,
                metadata={"profileId": body.profileId, "isDemo": True},
            )
            return await _issue_tokens_and_cookies(conn, response, user)


@router.post("/switch-profile", response_model=PortalSessionResponse)
async def switch_profile(
    body: SwitchProfileRequest,
    request: Request,
    response: Response,
    user: CurrentUser = Depends(get_current_user),
) -> PortalSessionResponse:
    if not (user.is_demo or user.role == "suntra_admin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Profile switching is allowed only for demo sessions or Suntra admins",
        )

    ip = get_client_ip(request)
    async with admin_conn() as conn:
        if user.role == "suntra_admin":
            org_row = await conn.fetchrow(
                """
                SELECT
                    o.id AS organization_id, o.name AS organization_name, o.contract_number,
                    COALESCE(
                        (SELECT a.profile_code FROM agents a WHERE a.organization_id = o.id ORDER BY a.created_at ASC LIMIT 1),
                        o.slug
                    ) AS profile_code
                FROM organizations o
                WHERE o.slug = $1
                LIMIT 1
                """,
                body.profileId,
            )
            if org_row is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Target organization profile not found",
                )
            next_user = CurrentUser(
                user_id=user.user_id,
                organization_id=str(org_row["organization_id"]),
                email=user.email,
                full_name=user.full_name,
                role="suntra_admin",
                role_label=user.role_label,
                organization_name=str(org_row["organization_name"]),
                contract_number=str(org_row["contract_number"]),
                profile_code=normalize_profile_code(org_row["profile_code"]),
                is_demo=user.is_demo,
            )
        else:
            row = await conn.fetchrow(
                """
                SELECT
                    u.id, u.organization_id, u.email, u.full_name, u.role, u.role_label,
                    o.name AS organization_name, o.contract_number,
                    COALESCE(
                        (SELECT a.profile_code FROM agents a WHERE a.organization_id = o.id ORDER BY a.created_at ASC LIMIT 1),
                        o.slug
                    ) AS profile_code
                FROM organizations o
                JOIN users u ON u.organization_id = o.id
                WHERE o.slug = $1 AND u.role = 'client_owner'
                ORDER BY u.created_at ASC
                LIMIT 1
                """,
                body.profileId,
            )
            if row is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Target organization profile not found",
                )
            next_user = _user_from_row(row, is_demo=True)

        async with conn.transaction():
            await _insert_audit(
                conn,
                organization_id=next_user.organization_id,
                actor_type="suntra_admin" if next_user.role == "suntra_admin" else "user",
                actor_id=next_user.email,
                action="auth.switch_profile",
                target_id=next_user.organization_id,
                ip_address=ip,
                metadata={"profileId": body.profileId, "role": next_user.role},
            )
            return await _issue_tokens_and_cookies(conn, response, next_user)


@router.post("/refresh", response_model=PortalSessionResponse)
async def refresh_session(
    request: Request,
    response: Response,
) -> PortalSessionResponse:
    raw_refresh = request.cookies.get(REFRESH_COOKIE_NAME)
    if not raw_refresh:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token missing",
        )

    is_demo = False
    access_token = extract_access_token(request)
    if access_token:
        try:
            is_demo = bool(decode_access_token(access_token).get("is_demo", False))
        except Exception:
            is_demo = False

    token_digest = hash_token(raw_refresh)
    async with admin_conn() as conn:
        row = await conn.fetchrow(
            """
            SELECT
                rt.id AS refresh_id,
                u.id, rt.organization_id, u.email, u.full_name, u.role, u.role_label,
                o.name AS organization_name, o.contract_number,
                COALESCE(
                    (SELECT a.profile_code FROM agents a WHERE a.organization_id = o.id ORDER BY a.created_at ASC LIMIT 1),
                    'sales-b2b'
                ) AS profile_code
            FROM refresh_tokens rt
            JOIN users u ON u.id = rt.user_id
            JOIN organizations o ON o.id = rt.organization_id
            WHERE rt.token_hash = $1
              AND rt.revoked_at IS NULL
              AND rt.expires_at > now()
            LIMIT 1
            """,
            token_digest,
        )
        if row is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired refresh token",
            )

        async with conn.transaction():
            revoked = await conn.fetchrow(
                """
                UPDATE refresh_tokens
                SET revoked_at = now()
                WHERE id = $1::uuid AND revoked_at IS NULL
                RETURNING id
                """,
                row["refresh_id"],
            )
            if revoked is None:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Refresh token already used or revoked",
                )
            user = _user_from_row(row, is_demo=is_demo)
            return await _issue_tokens_and_cookies(conn, response, user)


@router.post("/logout")
async def logout(
    request: Request,
    response: Response,
) -> dict[str, bool]:
    raw_refresh = request.cookies.get(REFRESH_COOKIE_NAME)
    access_token = extract_access_token(request)
    current: CurrentUser | None = None
    if access_token:
        try:
            current = get_current_user(request)
        except HTTPException:
            current = None

    ip = get_client_ip(request)
    async with admin_conn() as conn:
        if raw_refresh:
            await conn.execute(
                """
                UPDATE refresh_tokens
                SET revoked_at = now()
                WHERE token_hash = $1 AND revoked_at IS NULL
                """,
                hash_token(raw_refresh),
            )
        if current is not None:
            await _insert_audit(
                conn,
                organization_id=current.organization_id,
                actor_type="suntra_admin" if current.role == "suntra_admin" else "user",
                actor_id=current.email,
                action="auth.logout",
                target_id=current.user_id,
                ip_address=ip,
                metadata={"isDemo": current.is_demo},
            )

    clear_auth_cookies(response)
    return {"ok": True}


@router.get("/session", response_model=PortalSessionResponse)
async def get_session(user: CurrentUser = Depends(get_current_user)) -> PortalSessionResponse:
    return _to_session_response(user)


@router.post("/accept-invite", response_model=PortalSessionResponse)
async def accept_invite(
    body: AcceptInviteRequest,
    request: Request,
    response: Response,
) -> PortalSessionResponse:
    token_digest = hash_token(body.token)
    ip = get_client_ip(request)

    async with admin_conn() as conn:
        invite = await conn.fetchrow(
            """
            SELECT
                i.id, i.organization_id, i.email, i.full_name, i.role,
                o.name AS organization_name, o.contract_number,
                COALESCE(
                    (SELECT a.profile_code FROM agents a WHERE a.organization_id = o.id ORDER BY a.created_at ASC LIMIT 1),
                    'sales-b2b'
                ) AS profile_code
            FROM user_invites i
            JOIN organizations o ON o.id = i.organization_id
            WHERE i.token_hash = $1
              AND i.accepted_at IS NULL
              AND i.expires_at > now()
            LIMIT 1
            """,
            token_digest,
        )
        if invite is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invite token is invalid or expired",
            )

        email = str(invite["email"]).strip().lower()
        existing = await conn.fetchrow(
            "SELECT id FROM users WHERE lower(email) = $1 LIMIT 1",
            email,
        )
        if existing is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A user with this email is already registered",
            )

        raw_role = str(invite["role"])
        role: PortalUserRole = raw_role if raw_role in ROLE_LABELS else "client_operator"  # type: ignore[assignment]
        role_label = ROLE_LABELS[role]
        full_name = (body.fullName or str(invite["full_name"])).strip() or email
        pw_hash = hash_password(body.password)

        async with conn.transaction():
            created = await conn.fetchrow(
                """
                INSERT INTO users (organization_id, email, password_hash, full_name, role, role_label)
                VALUES ($1::uuid, $2, $3, $4, $5, $6)
                RETURNING id, organization_id, email, full_name, role, role_label
                """,
                invite["organization_id"],
                email,
                pw_hash,
                full_name,
                role,
                role_label,
            )
            await conn.execute(
                "UPDATE user_invites SET accepted_at = now() WHERE id = $1::uuid",
                invite["id"],
            )

            user = CurrentUser(
                user_id=str(created["id"]),
                organization_id=str(created["organization_id"]),
                email=str(created["email"]),
                full_name=str(created["full_name"]),
                role=role,
                role_label=role_label,
                organization_name=str(invite["organization_name"]),
                contract_number=str(invite["contract_number"]),
                profile_code=normalize_profile_code(invite["profile_code"]),
                is_demo=False,
            )
            await _insert_audit(
                conn,
                organization_id=user.organization_id,
                actor_type="user",
                actor_id=user.email,
                action="user.invite_accepted",
                target_id=user.user_id,
                ip_address=ip,
                metadata={"inviteId": str(invite["id"]), "role": role},
            )
            return await _issue_tokens_and_cookies(conn, response, user)
