from __future__ import annotations

import json
import uuid

import asyncpg
import httpx

from app.config import get_settings
from app.security import brute_force_guard, decrypt_secret

try:
    from tests.conftest import make_client
except ImportError:  # pragma: no cover
    from conftest import make_client  # type: ignore[no-redef]


ALL_13_TABLES = (
    "organizations",
    "users",
    "agents",
    "agent_versions",
    "agent_cases",
    "channel_connections",
    "conversations",
    "messages",
    "feedback_tickets",
    "knowledge_chunks",
    "audit_logs",
    "user_invites",
    "refresh_tokens",
)

RLS_ISOLATED_TABLES = (
    "organizations",
    "agents",
    "conversations",
    "messages",
    "channel_connections",
    "knowledge_chunks",
    "audit_logs",
)

ORG_A_EMAIL = "demo@vector-supply.ru"
ORG_A_NAME = "ООО «Вектор Промышленные Поставки»"
ORG_B_EMAIL = "support@medlogistic.ru"
ORG_B_NAME = "АО «МедЛогистик Групп»"
CLIENT_DEMO_PASSWORD = "suntra-demo"

ADMIN_EMAIL = "admin@suntra.ai"
ADMIN_PASSWORD = "suntra-ops-admin"


async def _login_client(client: httpx.AsyncClient, email: str, password: str) -> dict[str, object]:
    resp = await client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, f"Login failed for {email}: {resp.status_code} {resp.text}"
    return resp.json()


# ---------------------------------------------------------------------------
# 1. Schema & Forced RLS verification
# ---------------------------------------------------------------------------
async def test_schema_all_11_tables_and_rls_forced() -> None:
    settings = get_settings()
    conn = await asyncpg.connect(settings.database_admin_url)
    try:
        role_row = await conn.fetchrow(
            "SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = 'suntra_app'"
        )
        assert role_row is not None, "Role suntra_app must exist"
        assert role_row["rolsuper"] is False
        assert role_row["rolbypassrls"] is False

        rows = await conn.fetch(
            """
            SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
            FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public'
              AND c.relkind = 'r'
              AND c.relname = ANY($1::text[])
            """,
            list(ALL_13_TABLES),
        )
        by_name = {row["relname"]: row for row in rows}
        assert set(by_name.keys()) == set(ALL_13_TABLES)
        for tbl in ALL_13_TABLES:
            assert by_name[tbl]["relrowsecurity"] is True, f"RLS not enabled on {tbl}"
            assert by_name[tbl]["relforcerowsecurity"] is True, f"FORCE RLS not enabled on {tbl}"
    finally:
        await conn.close()


# ---------------------------------------------------------------------------
# 2. Direct SQL RLS isolation as suntra_app
# ---------------------------------------------------------------------------
async def test_direct_sql_rls_isolation() -> None:
    settings = get_settings()
    admin_conn = await asyncpg.connect(settings.database_admin_url)
    app_conn = await asyncpg.connect(settings.database_url)
    try:
        org_a_id = await admin_conn.fetchval(
            "SELECT organization_id FROM users WHERE email = $1",
            ORG_A_EMAIL,
        )
        org_b_id = await admin_conn.fetchval(
            "SELECT organization_id FROM users WHERE email = $1",
            ORG_B_EMAIL,
        )
        assert org_a_id is not None and org_b_id is not None
        assert org_a_id != org_b_id

        current_role = await app_conn.fetchval("SELECT current_user")
        assert current_role == "suntra_app"

        # Context set to Org A: Org B rows must be completely invisible
        await app_conn.execute("SELECT set_config('app.bypass_rls', 'off', false)")
        await app_conn.execute("SELECT set_config('app.org_id', $1, false)", str(org_a_id))

        visible_org_a = await app_conn.fetchval(
            "SELECT COUNT(*) FROM organizations WHERE id = $1",
            org_a_id,
        )
        assert visible_org_a == 1

        for table in RLS_ISOLATED_TABLES:
            col = "id" if table == "organizations" else "organization_id"
            count_org_b = await app_conn.fetchval(
                f"SELECT COUNT(*) FROM {table} WHERE {col} = $1",
                org_b_id,
            )
            assert count_org_b == 0, f"RLS leak detected in {table} for Org B while scoped to Org A"

        # Negative test: app.org_id unset ('') -> 0 rows visible across all tables
        await app_conn.execute("SELECT set_config('app.org_id', '', false)")
        for table in RLS_ISOLATED_TABLES:
            count_unset = await app_conn.fetchval(f"SELECT COUNT(*) FROM {table}")
            assert count_unset == 0, f"RLS leak detected in {table} when app.org_id is empty"
    finally:
        await app_conn.close()
        await admin_conn.close()


# ---------------------------------------------------------------------------
# 3. HTTP cross-tenant isolation & non-demo switch-profile guard
# ---------------------------------------------------------------------------
async def test_http_cross_tenant_isolation() -> None:
    async with await make_client() as client_a, await make_client() as client_b:
        session_a = await _login_client(client_a, ORG_A_EMAIL, CLIENT_DEMO_PASSWORD)
        session_b = await _login_client(client_b, ORG_B_EMAIL, CLIENT_DEMO_PASSWORD)
        assert session_a["organizationName"] == ORG_A_NAME
        assert session_b["organizationName"] == ORG_B_NAME
        assert session_b["isDemo"] is False

        overview_a = (await client_a.get("/api/v1/portal/overview")).json()
        overview_b = (await client_b.get("/api/v1/portal/overview")).json()
        assert overview_a["organizationName"] == ORG_A_NAME
        assert overview_b["organizationName"] == ORG_B_NAME

        dialogs_a = (await client_a.get("/api/v1/portal/dialogs")).json()
        dialogs_b = (await client_b.get("/api/v1/portal/dialogs")).json()
        assert len(dialogs_a) > 0
        assert len(dialogs_b) > 0

        ids_a = {d["id"] for d in dialogs_a}
        ids_b = {d["id"] for d in dialogs_b}
        assert ids_a.isdisjoint(ids_b), "Dialog IDs must not overlap between Org A and Org B"

        org_b_dialog_id = dialogs_b[0]["id"]
        org_b_msg_id = dialogs_b[0]["messages"][0]["id"]

        # Client A attempting Org B approval -> 404
        approval_resp = await client_a.post(
            f"/api/v1/portal/dialogs/{org_b_dialog_id}/messages/{org_b_msg_id}/approval",
            json={"resolution": "approved"},
        )
        assert approval_resp.status_code == 404

        # Client A attempting Org B feedback -> 404
        feedback_resp = await client_a.post(
            "/api/v1/portal/feedback",
            json={
                "dialogId": org_b_dialog_id,
                "messageId": org_b_msg_id,
                "issueType": "wrong_fact",
                "comment": "Cross-tenant isolation check",
            },
        )
        assert feedback_resp.status_code == 404

        # Non-demo user attempting switch-profile -> 403
        switch_resp = await client_b.post(
            "/api/v1/auth/switch-profile",
            json={"profileId": "sales-b2b"},
        )
        assert switch_resp.status_code == 403


# ---------------------------------------------------------------------------
# 4. HttpOnly cookies, refresh token rotation & replay protection, logout
# ---------------------------------------------------------------------------
async def test_auth_httponly_cookies_refresh_rotation_and_logout() -> None:
    async with await make_client() as client:
        login_resp = await client.post(
            "/api/v1/auth/login",
            json={"email": ORG_B_EMAIL, "password": CLIENT_DEMO_PASSWORD},
        )
        assert login_resp.status_code == 200

        set_cookies = login_resp.headers.get_list("set-cookie")
        assert any(
            h.startswith("suntra_access_token=") and "httponly" in h.lower()
            for h in set_cookies
        ), f"Missing HttpOnly on suntra_access_token: {set_cookies}"
        assert any(
            h.startswith("suntra_refresh_token=") and "httponly" in h.lower()
            for h in set_cookies
        ), f"Missing HttpOnly on suntra_refresh_token: {set_cookies}"

        old_refresh = client.cookies.get("suntra_refresh_token")
        assert old_refresh

        session_resp = await client.get("/api/v1/auth/session")
        assert session_resp.status_code == 200
        assert session_resp.json()["authenticated"] is True

        # Rotate refresh token
        refresh_resp = await client.post("/api/v1/auth/refresh")
        assert refresh_resp.status_code == 200
        rotated_set_cookies = refresh_resp.headers.get_list("set-cookie")
        assert any(
            h.startswith("suntra_refresh_token=") and "httponly" in h.lower()
            for h in rotated_set_cookies
        )
        new_refresh = client.cookies.get("suntra_refresh_token")
        assert new_refresh and new_refresh != old_refresh

        # Replay of old refresh token must fail with 401
        async with await make_client() as replay_client:
            replay_resp = await replay_client.post(
                "/api/v1/auth/refresh",
                cookies={"suntra_refresh_token": old_refresh},
            )
            assert replay_resp.status_code == 401

        # Logout revokes session
        logout_resp = await client.post("/api/v1/auth/logout")
        assert logout_resp.status_code in (200, 204)

        post_logout_session = await client.get("/api/v1/auth/session")
        assert post_logout_session.status_code == 401

        # New refresh token must also be rejected after logout
        async with await make_client() as post_logout_client:
            revoked_refresh_resp = await post_logout_client.post(
                "/api/v1/auth/refresh",
                cookies={"suntra_refresh_token": new_refresh},
            )
            assert revoked_refresh_resp.status_code == 401


# ---------------------------------------------------------------------------
# 5. Brute-force lockout returns 429 with Retry-After
# ---------------------------------------------------------------------------
async def test_bruteforce_lockout_returns_429() -> None:
    await brute_force_guard.clear_all()
    target_email = "bruteforce-test@vector-supply.ru"

    async with await make_client() as client:
        for attempt in range(5):
            resp = await client.post(
                "/api/v1/auth/login",
                json={"email": target_email, "password": f"wrong-{attempt}"},
            )
            assert resp.status_code == 401, f"Expected 401 on attempt {attempt + 1}, got {resp.status_code}"

        locked_resp = await client.post(
            "/api/v1/auth/login",
            json={"email": target_email, "password": "wrong-final"},
        )
        assert locked_resp.status_code == 429
        retry_after = locked_resp.headers.get("Retry-After") or locked_resp.headers.get("retry-after")
        assert retry_after is not None and int(retry_after) > 0


# ---------------------------------------------------------------------------
# 6. Channel credentials encrypted at rest with AES-256-GCM ("v1:...")
# ---------------------------------------------------------------------------
async def test_channel_credentials_aes256_gcm_encrypted() -> None:
    settings = get_settings()
    admin_conn = await asyncpg.connect(settings.database_admin_url)
    try:
        rows = await admin_conn.fetch(
            "SELECT id, name, channel_type, credentials_encrypted FROM channel_connections"
        )
        assert len(rows) > 0

        for row in rows:
            enc: str = row["credentials_encrypted"]
            assert isinstance(enc, str) and enc.startswith("v1:"), (
                f"Channel {row['name']} credentials_encrypted must start with 'v1:'"
            )
            lower_enc = enc.lower()
            for leaked_marker in ("bot_token", "api_key", "webhook_secret", "password", "secret"):
                assert leaked_marker not in lower_enc

            decrypted = decrypt_secret(enc)
            assert isinstance(decrypted, str) and len(decrypted.strip()) > 0
            if decrypted.strip().startswith("{"):
                parsed = json.loads(decrypted)
                assert isinstance(parsed, dict)
    finally:
        await admin_conn.close()


# ---------------------------------------------------------------------------
# 7. Portal workflows: kill switch, HITL approval, feedback, PII sandbox, audit
# ---------------------------------------------------------------------------
async def test_portal_workflows_kill_switch_hitl_feedback_sandbox() -> None:
    async with await make_client() as client:
        await _login_client(client, ORG_A_EMAIL, CLIENT_DEMO_PASSWORD)

        # 1) Kill switch: paused -> active
        pause_resp = await client.patch(
            "/api/v1/portal/agent/status",
            json={"status": "paused"},
        )
        assert pause_resp.status_code == 200
        assert (await client.get("/api/v1/portal/overview")).json()["status"] == "paused"

        activate_resp = await client.patch(
            "/api/v1/portal/agent/status",
            json={"status": "active"},
        )
        assert activate_resp.status_code == 200
        assert (await client.get("/api/v1/portal/overview")).json()["status"] == "active"

        # 2) HITL approval on pending dialog/message
        dialogs = (await client.get("/api/v1/portal/dialogs")).json()
        assert len(dialogs) > 0

        target_dialog_id: str | None = None
        target_msg_id: str | None = None
        for dlg in dialogs:
            for msg in dlg["messages"]:
                if msg.get("approvalState") == "pending":
                    target_dialog_id = dlg["id"]
                    target_msg_id = msg["id"]
                    break
            if target_dialog_id:
                break

        if target_dialog_id is None or target_msg_id is None:
            target_dialog_id = dialogs[0]["id"]
            target_msg_id = dialogs[0]["messages"][0]["id"]

        approval_resp = await client.post(
            f"/api/v1/portal/dialogs/{target_dialog_id}/messages/{target_msg_id}/approval",
            json={"resolution": "approved"},
        )
        assert approval_resp.status_code == 200

        updated_dialogs = (await client.get("/api/v1/portal/dialogs")).json()
        matched_dlg = next(d for d in updated_dialogs if d["id"] == target_dialog_id)
        matched_msg = next(m for m in matched_dlg["messages"] if m["id"] == target_msg_id)
        assert matched_msg.get("approvalState") == "approved"

        # 3) Feedback creation + listing
        unique_comment = f"Проверить расчёт скидки ({uuid.uuid4().hex[:8]})"
        fb_create_resp = await client.post(
            "/api/v1/portal/feedback",
            json={
                "dialogId": target_dialog_id,
                "messageId": target_msg_id,
                "issueType": "wrong_tone",
                "comment": unique_comment,
            },
        )
        assert fb_create_resp.status_code in (200, 201)

        fb_list_resp = await client.get("/api/v1/portal/feedback")
        assert fb_list_resp.status_code == 200
        fb_items = fb_list_resp.json()
        assert any(
            item["dialogId"] == target_dialog_id
            and item["messageId"] == target_msg_id
            and item["issueType"] == "wrong_tone"
            and item["comment"] == unique_comment
            for item in fb_items
        )

        # 4) Sandbox with Russian PII + guardrail block
        sandbox_resp = await client.post(
            "/api/v1/portal/sandbox",
            json={
                "input": (
                    "Меня зовут Иванов Пётр Сергеевич, телефон +7 916 555-12-34, "
                    "email p.ivanov@mail.ru, ИНН 7708412930, нужна скидка 15%"
                )
            },
        )
        assert sandbox_resp.status_code == 200
        sb = sandbox_resp.json()
        redacted = sb["redactedInput"]
        assert "[PERSON_1]" in redacted
        assert "[PHONE_1]" in redacted
        assert "[EMAIL_1]" in redacted
        assert "[INN_1]" in redacted
        assert "Иванов" not in redacted
        assert "+7 916 555-12-34" not in redacted
        assert "p.ivanov@mail.ru" not in redacted
        assert "7708412930" not in redacted
        assert sb["guardrailStatus"] == "blocked"
        assert sb["escalationTriggered"] is True

        # 5) Audit log reflects recorded actions
        audit_resp = await client.get("/api/v1/portal/audit")
        assert audit_resp.status_code == 200
        audit_items = audit_resp.json()
        assert len(audit_items) >= 3
        actions_blob = " ".join(str(item.get("action", "")).lower() for item in audit_items)
        assert any(
            kw in actions_blob
            for kw in ("status", "agent", "approval", "feedback", "sandbox")
        ), f"Expected workflow actions in audit log, got: {actions_blob}"


# ---------------------------------------------------------------------------
# 8. Suntra Ops admin endpoints + invite activation + clean tenant isolation
# ---------------------------------------------------------------------------
async def test_suntra_ops_and_invite_flow() -> None:
    # Client user must receive 403 on /api/v1/ops/organizations
    async with await make_client() as client_user:
        await _login_client(client_user, ORG_B_EMAIL, CLIENT_DEMO_PASSWORD)
        forbidden_resp = await client_user.get("/api/v1/ops/organizations")
        assert forbidden_resp.status_code == 403

    suffix = uuid.uuid4().hex[:6]
    digits_suffix = str(int(suffix, 16))[:6].zfill(6)
    org_name = f"ООО «ТестТех {suffix}»"
    invite_email = f"owner-{suffix}@testtech-{suffix}.ru"
    invite_password = f"StrongPass-{suffix}-2026!"

    async with await make_client() as admin_client:
        admin_session = await _login_client(admin_client, ADMIN_EMAIL, ADMIN_PASSWORD)
        assert admin_session["role"] == "suntra_admin"

        orgs_list_resp = await admin_client.get("/api/v1/ops/organizations")
        assert orgs_list_resp.status_code == 200
        assert len(orgs_list_resp.json()) >= 2

        # Create organization
        create_org_resp = await admin_client.post(
            "/api/v1/ops/organizations",
            json={
                "name": org_name,
                "inn": f"7709{digits_suffix}",
                "contractNumber": f"№ СТ-2026/{suffix}",
                "contourType": "cloud-ru-152",
                "logRetentionDays": 90,
                "agentName": f"TestTech Agent {suffix}",
            },
        )
        assert create_org_resp.status_code in (200, 201), create_org_resp.text
        created_org = create_org_resp.json()
        new_org_id = created_org["id"]

        # Import AgentConfig JSON
        import_resp = await admin_client.post(
            f"/api/v1/ops/organizations/{new_org_id}/import-config",
            json={
                "agentName": f"TestTech Agent {suffix}",
                "version": "v2.0",
                "changelog": "Automated Ops import test",
                "config": {
                    "intelligence": {
                        "customRole": "Консультация по промышленной логистике.",
                        "systemPrompt": "Отвечай строго по регламенту и прайс-листу.",
                        "ragSources": ["Прайс-лист 2026 PDF", "Регламент доставки"],
                        "llmClass": "enterprise-balanced",
                        "voiceEngine": "disabled",
                        "indexSync": "realtime-webhook",
                    },
                    "security": {
                        "maxDiscountPct": 3,
                        "hitlMode": "critical-gate",
                        "escalationSla": "15s",
                        "logRetentionDays": 90,
                        "deploymentContour": "cloud-ru-152",
                        "piiMasking": True,
                    },
                    "channels": ["telegram", "web-widget"],
                    "integrations": ["amocrm"],
                    "integrationAccess": {"amocrm": "read-write"},
                },
            },
        )
        assert import_resp.status_code in (200, 201), import_resp.text
        imported = import_resp.json()
        assert imported["agentId"]
        assert imported["version"] == "v2.0"
        assert imported["casesCount"] >= 3
        assert imported["connectionsCount"] >= 3

        # Create client invite
        invite_resp = await admin_client.post(
            f"/api/v1/ops/organizations/{new_org_id}/invites",
            json={
                "email": invite_email,
                "fullName": "Соколов Игорь Тестович",
                "role": "client_owner",
            },
        )
        assert invite_resp.status_code in (200, 201), invite_resp.text
        invite_data = invite_resp.json()
        invite_token = invite_data["token"]
        assert invite_token

    # Activate invite & log in as the newly onboarded tenant
    async with await make_client() as invited_client:
        accept_resp = await invited_client.post(
            "/api/v1/auth/accept-invite",
            json={
                "token": invite_token,
                "password": invite_password,
                "fullName": "Соколов Игорь Тестович",
            },
        )
        assert accept_resp.status_code in (200, 201), accept_resp.text

        new_session = await _login_client(invited_client, invite_email, invite_password)
        assert new_session["organizationName"] == org_name

        new_overview = (await invited_client.get("/api/v1/portal/overview")).json()
        assert new_overview["organizationName"] == org_name

        new_dialogs = (await invited_client.get("/api/v1/portal/dialogs")).json()
        assert new_dialogs == [], "New organization must see 0 dialogs from Org A or Org B"
