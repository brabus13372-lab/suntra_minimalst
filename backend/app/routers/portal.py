from __future__ import annotations

import ipaddress
import logging
import uuid
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status

from app.db import tenant_conn
from app.deps import (
    CurrentUser,
    get_client_ip,
    get_current_user,
    normalize_profile_code,
    parse_jsonb,
)
from app.orchestrator import orchestrator
from app.rag import delete_knowledge_source, ingest_document, list_knowledge_sources
from app.schemas import (
    AgentRuntimeStatus,
    ApprovalRequest,
    CaseCategory,
    DialogStatus,
    FeedbackCreateRequest,
    HardLimitItem,
    KnowledgeDocumentSummaryModel,
    KnowledgeDocumentUploadRequest,
    KnowledgeUploadResponseModel,
    KpiPeriod,
    MessageXRayTraceModel,
    PortalAgentOverviewResponse,
    PortalAuditLogItemModel,
    PortalCaseModel,
    PortalChannelIntegration,
    PortalDialogModel,
    PortalFeedbackItemModel,
    PortalKpiMetrics,
    PortalMessageModel,
    PortalPrivacyStatus,
    SandboxTestRequest,
    SandboxTestResultModel,
    ToggleAgentStatusRequest,
)
from app.telegram import get_agent_telegram_token, send_telegram_message

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1/portal", tags=["portal"])

DB_TO_API_DIALOG_STATUS: dict[str, DialogStatus] = {
    "resolved_by_ai": "resolved",
    "resolved": "resolved",
    "escalated_to_human": "escalated",
    "escalated": "escalated",
    "awaiting_approval": "awaiting_approval",
}

API_TO_DB_DIALOG_STATUS: dict[DialogStatus, str] = {
    "resolved": "resolved_by_ai",
    "escalated": "escalated_to_human",
    "awaiting_approval": "awaiting_approval",
}

DB_TO_API_MSG_ROLE: dict[str, Literal["client", "agent", "operator", "system"]] = {
    "incoming": "client",
    "client": "client",
    "agent": "agent",
    "operator": "operator",
    "system": "system",
}

DB_TO_API_APPROVAL: dict[str, Literal["pending", "approved", "taken_over"] | None] = {
    "not_required": None,
    "pending": "pending",
    "approved": "approved",
    "taken_over": "taken_over",
    "rejected": "taken_over",
}


def _db_ip(ip: str) -> str | None:
    try:
        ipaddress.ip_address(ip)
        return ip
    except ValueError:
        return None


def _parse_uuid(value: str) -> uuid.UUID | None:
    try:
        return uuid.UUID(value)
    except ValueError:
        return None


async def _resolve_agent_id(conn: Any, user: CurrentUser) -> uuid.UUID:
    row = await conn.fetchrow(
        """
        SELECT id
        FROM agents
        WHERE organization_id = $1::uuid
        ORDER BY (profile_code = $2) DESC, created_at ASC
        LIMIT 1
        """,
        uuid.UUID(user.organization_id),
        user.profile_code,
    )
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Agent not found for organization",
        )
    return row["id"]


async def _insert_tenant_audit(
    conn: Any,
    *,
    organization_id: str,
    user: CurrentUser,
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
        "suntra_admin" if user.role == "suntra_admin" else "user",
        user.email,
        action,
        target_id,
        _db_ip(ip_address),
        metadata,
    )


async def _fetch_overview(conn: Any, organization_id: str) -> PortalAgentOverviewResponse:
    row = await conn.fetchrow(
        """
        SELECT
            o.name AS organization_name,
            o.contract_number,
            a.id AS agent_id,
            a.profile_code,
            a.profile_short_label,
            a.profile_tagline,
            a.name AS agent_name,
            a.version,
            a.status,
            a.role_summary,
            a.functions_json,
            a.hard_limits_json,
            a.kpi_json,
            a.privacy_policy_json
        FROM agents a
        JOIN organizations o ON o.id = a.organization_id
        WHERE a.organization_id = $1::uuid
        ORDER BY a.created_at ASC
        LIMIT 1
        """,
        uuid.UUID(organization_id),
    )
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Agent configuration not found for organization",
        )

    conn_rows = await conn.fetch(
        """
        SELECT id, external_id, name, kind, protocol, access_mode, status
        FROM channel_connections
        WHERE agent_id = $1::uuid
        ORDER BY kind ASC, created_at ASC
        """,
        row["agent_id"],
    )

    privacy_raw = parse_jsonb(row["privacy_policy_json"], {})
    if not isinstance(privacy_raw, dict):
        privacy_raw = {}
    privacy = PortalPrivacyStatus(
        storageRegion=str(privacy_raw.get("storageRegion", "РФ")),
        aiTrainingDisabled=bool(privacy_raw.get("aiTrainingDisabled", True)),
        piiShieldEnabled=bool(privacy_raw.get("piiShieldEnabled", True)),
        contourLabel=str(privacy_raw.get("contourLabel", "Контур А · PII-щит + ZDR")),
        llmPolicyNote=str(
            privacy_raw.get("llmPolicyNote", "Хранение: РФ · Обучение ИИ: Откл · PII-щит: Вкл")
        ),
    )

    kpi_raw = parse_jsonb(row["kpi_json"], {})
    if not isinstance(kpi_raw, dict):
        kpi_raw = {}
    kpi: dict[KpiPeriod, PortalKpiMetrics] = {}
    for period in ("7d", "30d"):
        p_key: KpiPeriod = period
        p_data = kpi_raw.get(period) if isinstance(kpi_raw.get(period), dict) else {}
        kpi[p_key] = PortalKpiMetrics(
            dialogsTotal=int(p_data.get("dialogsTotal", 0)),
            resolvedByAiPct=int(p_data.get("resolvedByAiPct", 0)),
            escalationsCount=int(p_data.get("escalationsCount", 0)),
            medianResponseSec=float(p_data.get("medianResponseSec", 0.0)),
        )

    functions_raw = parse_jsonb(row["functions_json"], [])
    functions = [str(item) for item in functions_raw] if isinstance(functions_raw, list) else []

    limits_raw = parse_jsonb(row["hard_limits_json"], [])
    hard_limits: list[HardLimitItem] = []
    if isinstance(limits_raw, list):
        for item in limits_raw:
            if isinstance(item, dict):
                hard_limits.append(
                    HardLimitItem(
                        label=str(item.get("label", "")),
                        value=str(item.get("value", "")),
                    )
                )

    connections: list[PortalChannelIntegration] = []
    for c in conn_rows:
        connections.append(
            PortalChannelIntegration(
                id=str(c["external_id"] or c["id"]),
                name=str(c["name"]),
                kind="channel" if c["kind"] == "channel" else "integration",
                protocol=str(c["protocol"]),
                status="degraded" if c["status"] == "degraded" else "online",
                accessMode="read-only" if c["access_mode"] == "read-only" else "read-write",
            )
        )

    agent_status: AgentRuntimeStatus = "paused" if row["status"] == "paused" else "active"

    return PortalAgentOverviewResponse(
        profileId=normalize_profile_code(row["profile_code"]),
        profileShortLabel=str(row["profile_short_label"] or row["agent_name"]),
        profileTagline=str(row["profile_tagline"] or ""),
        organizationName=str(row["organization_name"]),
        contractNumber=str(row["contract_number"]),
        agentName=str(row["agent_name"]),
        version=str(row["version"]),
        status=agent_status,
        privacy=privacy,
        kpi=kpi,
        roleSummary=str(row["role_summary"] or ""),
        functions=functions,
        hardLimits=hard_limits,
        connections=connections,
    )


def _map_message_row(m: Any) -> PortalMessageModel:
    trace_raw = parse_jsonb(m["trace_json"], None)
    trace: MessageXRayTraceModel | None = None
    if isinstance(trace_raw, dict) and trace_raw:
        trace = MessageXRayTraceModel.model_validate(trace_raw)

    raw_role = str(m["role"] or "client")
    role = DB_TO_API_MSG_ROLE.get(raw_role, "client")

    raw_approval = m["approval_status"]
    approval_state = (
        DB_TO_API_APPROVAL.get(str(raw_approval)) if raw_approval is not None else None
    )

    return PortalMessageModel(
        id=str(m["external_id"] or m["id"]),
        role=role,
        author=str(m["author"]),
        timestamp=str(m["display_timestamp"]),
        content=str(m["content"]),
        redactedContent=str(m["redacted_content"]) if m["redacted_content"] is not None else None,
        trace=trace,
        approvalState=approval_state,
    )


async def _build_dialog_models(conn: Any, conv_rows: list[Any]) -> list[PortalDialogModel]:
    if not conv_rows:
        return []

    conv_ids = [row["id"] for row in conv_rows]
    msg_rows = await conn.fetch(
        """
        SELECT
            id, conversation_id, external_id, role, author, display_timestamp,
            content, redacted_content, trace_json, approval_status
        FROM messages
        WHERE conversation_id = ANY($1::uuid[])
        ORDER BY created_at ASC, id ASC
        """,
        conv_ids,
    )

    messages_by_conv: dict[uuid.UUID, list[PortalMessageModel]] = {cid: [] for cid in conv_ids}
    for m in msg_rows:
        messages_by_conv.setdefault(m["conversation_id"], []).append(_map_message_row(m))

    result: list[PortalDialogModel] = []
    for c in conv_rows:
        raw_status = str(c["status"] or "resolved_by_ai")
        dialog_status: DialogStatus = DB_TO_API_DIALOG_STATUS.get(raw_status, "resolved")
        result.append(
            PortalDialogModel(
                id=str(c["external_id"] or c["id"]),
                profileId=normalize_profile_code(c["profile_code"]),
                channel=str(c["channel_type"]),
                contactName=str(c["contact_display_name"]),
                contactMeta=str(c["contact_meta"] or ""),
                status=dialog_status,
                primaryCaseCode=str(c["primary_case_code"]),
                primaryCaseTitle=str(c["primary_case_title"]),
                updatedAt=str(c["display_updated_at"]),
                preview=str(c["preview"]),
                summary=str(c["summary"]) if c["summary"] is not None else None,
                messages=messages_by_conv.get(c["id"], []),
            )
        )
    return result


async def _find_conversation(conn: Any, dialog_id: str) -> Any:
    parsed = _parse_uuid(dialog_id)
    if parsed is not None:
        return await conn.fetchrow(
            """
            SELECT c.*, a.profile_code
            FROM conversations c
            JOIN agents a ON a.id = c.agent_id
            WHERE c.id = $1::uuid OR c.external_id = $2
            LIMIT 1
            """,
            parsed,
            dialog_id,
        )
    return await conn.fetchrow(
        """
        SELECT c.*, a.profile_code
        FROM conversations c
        JOIN agents a ON a.id = c.agent_id
        WHERE c.external_id = $1
        LIMIT 1
        """,
        dialog_id,
    )


async def _find_message(conn: Any, conversation_uuid: uuid.UUID, message_id: str) -> Any:
    parsed = _parse_uuid(message_id)
    if parsed is not None:
        return await conn.fetchrow(
            """
            SELECT *
            FROM messages
            WHERE conversation_id = $1::uuid AND (id = $2::uuid OR external_id = $3)
            LIMIT 1
            """,
            conversation_uuid,
            parsed,
            message_id,
        )
    return await conn.fetchrow(
        """
        SELECT *
        FROM messages
        WHERE conversation_id = $1::uuid AND external_id = $2
        LIMIT 1
        """,
        conversation_uuid,
        message_id,
    )


@router.get("/overview", response_model=PortalAgentOverviewResponse)
async def get_overview(
    user: CurrentUser = Depends(get_current_user),
) -> PortalAgentOverviewResponse:
    async with tenant_conn(user.organization_id) as conn:
        return await _fetch_overview(conn, user.organization_id)


@router.patch("/agent/status", response_model=PortalAgentOverviewResponse)
async def update_agent_status(
    body: ToggleAgentStatusRequest,
    request: Request,
    user: CurrentUser = Depends(get_current_user),
) -> PortalAgentOverviewResponse:
    ip = get_client_ip(request)
    async with tenant_conn(user.organization_id) as conn:
        async with conn.transaction():
            agent = await conn.fetchrow(
                """
                SELECT id, status
                FROM agents
                WHERE organization_id = $1::uuid
                ORDER BY created_at ASC
                LIMIT 1
                """,
                uuid.UUID(user.organization_id),
            )
            if agent is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Agent not found for organization",
                )

            await conn.execute(
                "UPDATE agents SET status = $1, updated_at = now() WHERE id = $2::uuid",
                body.status,
                agent["id"],
            )
            await _insert_tenant_audit(
                conn,
                organization_id=user.organization_id,
                user=user,
                action="agent.status_changed",
                target_id=str(agent["id"]),
                ip_address=ip,
                metadata={"previousStatus": str(agent["status"]), "newStatus": body.status},
            )
        return await _fetch_overview(conn, user.organization_id)


@router.get("/dialogs", response_model=list[PortalDialogModel])
async def list_dialogs(
    status_filter: DialogStatus | Literal["all"] | None = Query(default=None, alias="status"),
    case_code: str | None = Query(default=None, alias="caseCode"),
    query: str | None = Query(default=None),
    user: CurrentUser = Depends(get_current_user),
) -> list[PortalDialogModel]:
    conditions: list[str] = ["c.organization_id = $1::uuid"]
    params: list[Any] = [uuid.UUID(user.organization_id)]

    if status_filter and status_filter != "all":
        db_status = API_TO_DB_DIALOG_STATUS.get(status_filter)
        if db_status:
            params.append(db_status)
            conditions.append(f"c.status = ${len(params)}")

    if case_code and case_code != "all":
        params.append(case_code)
        conditions.append(f"c.primary_case_code = ${len(params)}")

    clean_query = query.strip() if query else ""
    if clean_query:
        params.append(f"%{clean_query}%")
        idx = len(params)
        conditions.append(
            f"""(
                c.contact_display_name ILIKE ${idx}
                OR c.contact_meta ILIKE ${idx}
                OR c.channel_type ILIKE ${idx}
                OR c.primary_case_code ILIKE ${idx}
                OR c.primary_case_title ILIKE ${idx}
                OR c.preview ILIKE ${idx}
                OR COALESCE(c.summary, '') ILIKE ${idx}
                OR EXISTS (
                    SELECT 1 FROM messages m
                    WHERE m.conversation_id = c.id
                      AND (m.content ILIKE ${idx} OR COALESCE(m.redacted_content, '') ILIKE ${idx})
                )
            )"""
        )

    where_sql = " AND ".join(conditions)
    sql = f"""
        SELECT
            c.id, c.external_id, c.channel_type, c.contact_display_name, c.contact_meta,
            c.status, c.primary_case_code, c.primary_case_title, c.display_updated_at,
            c.preview, c.summary, a.profile_code
        FROM conversations c
        JOIN agents a ON a.id = c.agent_id
        WHERE {where_sql}
        ORDER BY c.updated_at DESC, c.id ASC
    """

    async with tenant_conn(user.organization_id) as conn:
        conv_rows = await conn.fetch(sql, *params)
        return await _build_dialog_models(conn, conv_rows)


@router.get("/cases", response_model=list[PortalCaseModel])
async def list_cases(
    user: CurrentUser = Depends(get_current_user),
) -> list[PortalCaseModel]:
    async with tenant_conn(user.organization_id) as conn:
        rows = await conn.fetch(
            """
            SELECT
                ac.id, ac.code, ac.title, ac.category, ac.trigger_description,
                ac.behavior_instructions, ac.escalation_action, ac.hit_count,
                ac.sample_prompts_json, a.profile_code
            FROM agent_cases ac
            JOIN agents a ON a.id = ac.agent_id
            WHERE ac.organization_id = $1::uuid AND ac.is_active = true
            ORDER BY ac.code ASC
            """,
            uuid.UUID(user.organization_id),
        )

    valid_categories: tuple[CaseCategory, ...] = ("standard", "guardrail", "escalation")
    result: list[PortalCaseModel] = []
    for r in rows:
        raw_cat = str(r["category"] or "standard")
        category: CaseCategory = raw_cat if raw_cat in valid_categories else "standard"  # type: ignore[assignment]
        prompts_raw = parse_jsonb(r["sample_prompts_json"], [])
        sample_prompts = [str(p) for p in prompts_raw] if isinstance(prompts_raw, list) else []
        result.append(
            PortalCaseModel(
                id=str(r["id"]),
                profileId=normalize_profile_code(r["profile_code"]),
                code=str(r["code"]),
                title=str(r["title"]),
                category=category,
                trigger=str(r["trigger_description"]),
                responseAlgorithm=str(r["behavior_instructions"]),
                escalationRule=str(r["escalation_action"]),
                hitCount=int(r["hit_count"] or 0),
                samplePrompts=sample_prompts,
            )
        )
    return result


@router.post(
    "/dialogs/{dialog_id}/messages/{message_id}/approval",
    response_model=PortalDialogModel,
)
async def resolve_dialog_approval(
    dialog_id: str,
    message_id: str,
    body: ApprovalRequest,
    request: Request,
    user: CurrentUser = Depends(get_current_user),
) -> PortalDialogModel:
    ip = get_client_ip(request)
    new_conv_status = "resolved_by_ai" if body.resolution == "approved" else "escalated_to_human"

    async with tenant_conn(user.organization_id) as conn:
        async with conn.transaction():
            conv = await _find_conversation(conn, dialog_id)
            if conv is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Dialog not found",
                )

            msg = await _find_message(conn, conv["id"], message_id)
            if msg is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Message not found",
                )

            locked_msg = await conn.fetchrow(
                "SELECT * FROM messages WHERE id = $1::uuid FOR UPDATE",
                msg["id"],
            )
            if locked_msg is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Message not found",
                )
            msg = locked_msg

            was_pending = str(msg["approval_status"]) == "pending"
            if was_pending:
                await conn.execute(
                    "UPDATE messages SET approval_status = $1 WHERE id = $2::uuid",
                    body.resolution,
                    msg["id"],
                )
                await conn.execute(
                    "UPDATE conversations SET status = $1, updated_at = now() WHERE id = $2::uuid",
                    new_conv_status,
                    conv["id"],
                )

            await _insert_tenant_audit(
                conn,
                organization_id=user.organization_id,
                user=user,
                action="hitl.resolved",
                target_id=str(msg["external_id"] or msg["id"]),
                ip_address=ip,
                metadata={
                    "dialogId": str(conv["external_id"] or conv["id"]),
                    "messageId": str(msg["external_id"] or msg["id"]),
                    "resolution": body.resolution,
                    "alreadyResolved": not was_pending,
                },
            )

        refreshed_conv = await _find_conversation(conn, str(conv["id"]))
        dialogs = await _build_dialog_models(conn, [refreshed_conv] if refreshed_conv else [])
        if not dialogs:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dialog not found")
        dialog_model = dialogs[0]

    if body.resolution == "approved" and was_pending and str(conv["channel_type"]) == "telegram":
        delivery_action: str | None = None
        delivery_error: str | None = None
        try:
            bot_token = await get_agent_telegram_token(conv["agent_id"])
            if bot_token and conv["external_chat_id"]:
                sent = await send_telegram_message(
                    bot_token,
                    str(conv["external_chat_id"]),
                    str(msg["content"]),
                )
                delivery_action = (
                    "hitl.telegram_delivered" if sent else "hitl.telegram_delivery_failed"
                )
        except Exception as exc:
            logger.warning(
                "Failed to send approved HITL reply to Telegram for dialog %s: %s",
                conv["id"],
                exc,
            )
            if conv["external_chat_id"]:
                delivery_action = "hitl.telegram_delivery_failed"
                delivery_error = str(exc)

        if delivery_action is not None:
            try:
                async with tenant_conn(user.organization_id) as audit_conn:
                    metadata: dict[str, Any] = {
                        "dialogId": str(conv["external_id"] or conv["id"]),
                        "messageId": str(msg["external_id"] or msg["id"]),
                        "chatId": str(conv["external_chat_id"]),
                    }
                    if delivery_error is not None:
                        metadata["error"] = delivery_error
                    await _insert_tenant_audit(
                        audit_conn,
                        organization_id=user.organization_id,
                        user=user,
                        action=delivery_action,
                        target_id=str(msg["external_id"] or msg["id"]),
                        ip_address=ip,
                        metadata=metadata,
                    )
            except Exception as exc:
                logger.warning(
                    "Failed to record Telegram delivery audit log for dialog %s: %s",
                    conv["id"],
                    exc,
                )

    return dialog_model


@router.post(
    "/dialogs/{dialog_id}/resume-ai",
    response_model=PortalDialogModel,
)
async def resume_dialog_ai(
    dialog_id: str,
    request: Request,
    user: CurrentUser = Depends(get_current_user),
) -> PortalDialogModel:
    ip = get_client_ip(request)
    async with tenant_conn(user.organization_id) as conn:
        async with conn.transaction():
            conv = await _find_conversation(conn, dialog_id)
            if conv is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Dialog not found",
                )

            previous_status = str(conv["status"])
            await conn.execute(
                "UPDATE conversations SET status = 'resolved_by_ai', updated_at = now() WHERE id = $1::uuid",
                conv["id"],
            )
            await _insert_tenant_audit(
                conn,
                organization_id=user.organization_id,
                user=user,
                action="dialog.ai_resumed",
                target_id=str(conv["external_id"] or conv["id"]),
                ip_address=ip,
                metadata={
                    "dialogId": str(conv["external_id"] or conv["id"]),
                    "previousStatus": previous_status,
                    "newStatus": "resolved_by_ai",
                },
            )

        refreshed_conv = await _find_conversation(conn, str(conv["id"]))
        dialogs = await _build_dialog_models(conn, [refreshed_conv] if refreshed_conv else [])
        if not dialogs:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dialog not found")
        return dialogs[0]


@router.get("/feedback", response_model=list[PortalFeedbackItemModel])
async def list_feedback(
    user: CurrentUser = Depends(get_current_user),
) -> list[PortalFeedbackItemModel]:
    async with tenant_conn(user.organization_id) as conn:
        rows = await conn.fetch(
            """
            SELECT
                ft.id, ft.conversation_id, ft.message_id, ft.issue_type, ft.comment, ft.created_at,
                c.external_id AS conv_external_id,
                m.external_id AS msg_external_id
            FROM feedback_tickets ft
            LEFT JOIN conversations c ON c.id = ft.conversation_id
            LEFT JOIN messages m ON m.id = ft.message_id
            WHERE ft.organization_id = $1::uuid
            ORDER BY ft.created_at DESC
            """,
            uuid.UUID(user.organization_id),
        )

    return [
        PortalFeedbackItemModel(
            id=str(r["id"]),
            dialogId=str(r["conv_external_id"] or r["conversation_id"]),
            messageId=str(r["msg_external_id"] or r["message_id"]),
            issueType=r["issue_type"],
            comment=str(r["comment"]),
            createdAt=r["created_at"].isoformat(),
        )
        for r in rows
    ]


@router.post("/feedback", response_model=PortalFeedbackItemModel)
async def create_feedback(
    body: FeedbackCreateRequest,
    request: Request,
    user: CurrentUser = Depends(get_current_user),
) -> PortalFeedbackItemModel:
    comment = body.comment.strip()
    if not comment:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Feedback comment must not be empty",
        )

    ip = get_client_ip(request)
    async with tenant_conn(user.organization_id) as conn:
        async with conn.transaction():
            conv = await _find_conversation(conn, body.dialogId)
            if conv is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Target dialog not found",
                )

            msg = await _find_message(conn, conv["id"], body.messageId)
            if msg is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Target message not found",
                )

            created = await conn.fetchrow(
                """
                INSERT INTO feedback_tickets (
                    organization_id, conversation_id, message_id, author_user_id, issue_type, comment
                )
                VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6)
                RETURNING id, created_at
                """,
                uuid.UUID(user.organization_id),
                conv["id"],
                msg["id"],
                uuid.UUID(user.user_id),
                body.issueType,
                comment,
            )

            dialog_ext = str(conv["external_id"] or conv["id"])
            message_ext = str(msg["external_id"] or msg["id"])
            await _insert_tenant_audit(
                conn,
                organization_id=user.organization_id,
                user=user,
                action="feedback.submitted",
                target_id=str(created["id"]),
                ip_address=ip,
                metadata={
                    "dialogId": dialog_ext,
                    "messageId": message_ext,
                    "issueType": body.issueType,
                },
            )

    return PortalFeedbackItemModel(
        id=str(created["id"]),
        dialogId=dialog_ext,
        messageId=message_ext,
        issueType=body.issueType,
        comment=comment,
        createdAt=created["created_at"].isoformat(),
    )


@router.post("/sandbox", response_model=SandboxTestResultModel)
async def run_sandbox(
    body: SandboxTestRequest,
    request: Request,
    user: CurrentUser = Depends(get_current_user),
) -> SandboxTestResultModel:
    raw_input = body.input.strip()
    if not raw_input:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Sandbox input must not be empty",
        )

    ip = get_client_ip(request)
    try:
        result = await orchestrator.run_sandbox(
            organization_id=user.organization_id,
            raw_input=raw_input,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc

    async with tenant_conn(user.organization_id) as conn:
        await _insert_tenant_audit(
            conn,
            organization_id=user.organization_id,
            user=user,
            action="sandbox.tested",
            target_id=user.organization_id,
            ip_address=ip,
            metadata={
                "matchedCaseCode": result.get("matchedCaseCode"),
                "guardrailStatus": result.get("guardrailStatus"),
                "piiMaskedCount": len(result.get("piiReplacements", [])),
            },
        )

    return SandboxTestResultModel.model_validate(result)


@router.get("/audit", response_model=list[PortalAuditLogItemModel])
async def list_audit_logs(
    user: CurrentUser = Depends(get_current_user),
) -> list[PortalAuditLogItemModel]:
    async with tenant_conn(user.organization_id) as conn:
        rows = await conn.fetch(
            """
            SELECT id, actor_type, actor_id, action, target_id, ip_address, metadata_json, created_at
            FROM audit_logs
            WHERE organization_id = $1::uuid
            ORDER BY created_at DESC
            LIMIT 50
            """,
            uuid.UUID(user.organization_id),
        )

    return [
        PortalAuditLogItemModel(
            id=str(r["id"]),
            actorType=str(r["actor_type"]),
            actorId=str(r["actor_id"]),
            action=str(r["action"]),
            targetId=str(r["target_id"]) if r["target_id"] is not None else None,
            ipAddress=str(r["ip_address"]) if r["ip_address"] is not None else None,
            createdAt=r["created_at"].isoformat(),
            metadata=parse_jsonb(r["metadata_json"], {}),
        )
        for r in rows
    ]


@router.get("/knowledge", response_model=list[KnowledgeDocumentSummaryModel])
async def list_knowledge(
    user: CurrentUser = Depends(get_current_user),
) -> list[KnowledgeDocumentSummaryModel]:
    async with tenant_conn(user.organization_id) as conn:
        agent_id = await _resolve_agent_id(conn, user)
        sources = await list_knowledge_sources(conn, uuid.UUID(user.organization_id), agent_id)
    return [KnowledgeDocumentSummaryModel.model_validate(item) for item in sources]


@router.post("/knowledge", response_model=KnowledgeUploadResponseModel)
async def upload_knowledge(
    body: KnowledgeDocumentUploadRequest,
    request: Request,
    user: CurrentUser = Depends(get_current_user),
) -> KnowledgeUploadResponseModel:
    source_name = body.sourceName.strip()
    content = body.content.strip()
    if not source_name or not content:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="sourceName and content must not be empty",
        )

    ip = get_client_ip(request)
    org_uuid = uuid.UUID(user.organization_id)
    async with tenant_conn(user.organization_id) as conn:
        async with conn.transaction():
            agent_id = await _resolve_agent_id(conn, user)
            chunks_inserted = await ingest_document(
                conn,
                org_uuid,
                agent_id,
                source_name,
                content,
                replace_existing=body.replaceExisting,
            )
            await _insert_tenant_audit(
                conn,
                organization_id=user.organization_id,
                user=user,
                action="knowledge.uploaded",
                target_id=source_name,
                ip_address=ip,
                metadata={
                    "agentId": str(agent_id),
                    "sourceName": source_name,
                    "chunksInserted": chunks_inserted,
                    "replaceExisting": body.replaceExisting,
                },
            )

    return KnowledgeUploadResponseModel(
        sourceName=source_name,
        chunksInserted=chunks_inserted,
    )


@router.delete("/knowledge/{source_name}")
async def remove_knowledge_source(
    source_name: str,
    request: Request,
    user: CurrentUser = Depends(get_current_user),
) -> dict[str, Any]:
    clean_name = source_name.strip()
    if not clean_name:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="source_name must not be empty",
        )

    ip = get_client_ip(request)
    org_uuid = uuid.UUID(user.organization_id)
    async with tenant_conn(user.organization_id) as conn:
        async with conn.transaction():
            agent_id = await _resolve_agent_id(conn, user)
            deleted = await delete_knowledge_source(conn, org_uuid, agent_id, clean_name)
            if deleted == 0:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Knowledge source {clean_name!r} not found",
                )
            await _insert_tenant_audit(
                conn,
                organization_id=user.organization_id,
                user=user,
                action="knowledge.deleted",
                target_id=clean_name,
                ip_address=ip,
                metadata={
                    "agentId": str(agent_id),
                    "sourceName": clean_name,
                    "deletedChunks": deleted,
                },
            )

    return {"sourceName": clean_name, "deletedChunks": deleted}
