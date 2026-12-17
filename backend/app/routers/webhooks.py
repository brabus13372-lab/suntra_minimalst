from __future__ import annotations

import hmac
import ipaddress
import json
import logging
import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request, status

from app.orchestrator import orchestrator
from app.db import admin_conn
from app.deps import CurrentUser, get_client_ip, require_suntra_admin
from app.schemas import (
    TelegramChannelConfigRequest,
    TelegramChannelConfigResponse,
    TelegramWebhookResponse,
)
from app.security import decrypt_secret, encrypt_secret
from app.telegram import extract_telegram_message, send_telegram_message

logger = logging.getLogger(__name__)

router = APIRouter(tags=["webhooks"])


def _parse_uuid(value: str, detail: str) -> uuid.UUID:
    try:
        return uuid.UUID(value)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=detail,
        ) from exc


def _valid_ip(ip: str) -> str | None:
    try:
        ipaddress.ip_address(ip)
        return ip
    except ValueError:
        return None


@router.post(
    "/api/v1/webhooks/telegram/{agent_id}",
    response_model=TelegramWebhookResponse,
)
async def telegram_webhook(
    agent_id: str,
    request: Request,
) -> TelegramWebhookResponse:
    """Receive Telegram Bot API webhook updates, verify secret token, and dispatch to orchestrator."""
    agent_uuid = _parse_uuid(agent_id, "Invalid agent_id")
    header_secret = request.headers.get("X-Telegram-Bot-Api-Secret-Token", "")

    async with admin_conn() as conn:
        row = await conn.fetchrow(
            """
            SELECT a.organization_id, cc.credentials_encrypted
            FROM agents a
            JOIN channel_connections cc ON cc.agent_id = a.id
            WHERE a.id = $1::uuid AND cc.channel_type = 'telegram'
            LIMIT 1
            """,
            agent_uuid,
        )

    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Telegram channel not configured for agent",
        )

    try:
        decrypted = decrypt_secret(str(row["credentials_encrypted"]))
        creds = json.loads(decrypted)
    except Exception as exc:
        logger.warning("Failed to decrypt Telegram credentials for agent %s: %s", agent_uuid, exc)
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid webhook secret",
        ) from exc

    if not isinstance(creds, dict):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid webhook secret",
        )

    expected_secret = str(creds.get("webhook_secret") or "")
    if (
        not expected_secret
        or not header_secret
        or not hmac.compare_digest(header_secret, expected_secret)
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid webhook secret",
        )

    try:
        payload: Any = await request.json()
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid JSON payload",
        ) from exc

    if not isinstance(payload, dict):
        return TelegramWebhookResponse(status="ignored")

    incoming = extract_telegram_message(payload)
    if incoming is None:
        return TelegramWebhookResponse(status="ignored")

    org_id = str(row["organization_id"])
    bot_token = str(creds.get("bot_token") or "").strip()

    result = dict(
        await orchestrator.handle_incoming_message(
            organization_id=org_id,
            agent_id=str(agent_uuid),
            channel_type="telegram",
            external_chat_id=str(incoming.chat_id),
            external_message_id=f"tg:{incoming.chat_id}:{incoming.message_id}",
            sender_name=incoming.sender_name,
            text=incoming.text,
        )
    )

    if result.get("status") == "ok" and result.get("replyText") and bot_token:
        sent = await send_telegram_message(
            bot_token,
            incoming.chat_id,
            str(result["replyText"]),
        )
        result["outboundSent"] = sent

    return TelegramWebhookResponse(**result)


@router.post(
    "/api/v1/ops/organizations/{org_id}/channels/telegram",
    response_model=TelegramChannelConfigResponse,
)
async def configure_telegram_channel(
    org_id: str,
    body: TelegramChannelConfigRequest,
    request: Request,
    user: CurrentUser = Depends(require_suntra_admin),
) -> TelegramChannelConfigResponse:
    """Encrypt and store Telegram Bot API credentials for an organization's primary agent."""
    org_uuid = _parse_uuid(org_id, "Invalid organization_id")
    ip_address = _valid_ip(get_client_ip(request))

    encrypted_creds = encrypt_secret(
        json.dumps(
            {
                "bot_token": body.botToken,
                "webhook_secret": body.webhookSecret,
                "bot_username": body.botUsername or "",
            },
            ensure_ascii=False,
        )
    )

    async with admin_conn() as conn:
        agent = await conn.fetchrow(
            """
            SELECT id
            FROM agents
            WHERE organization_id = $1::uuid
            ORDER BY created_at ASC
            LIMIT 1
            """,
            org_uuid,
        )
        if agent is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Organization or agent not found",
            )

        agent_id = agent["id"]
        existing = await conn.fetchrow(
            """
            SELECT id
            FROM channel_connections
            WHERE agent_id = $1::uuid AND channel_type = 'telegram'
            LIMIT 1
            """,
            agent_id,
        )

        if existing is not None:
            conn_id = existing["id"]
            await conn.execute(
                """
                UPDATE channel_connections
                SET credentials_encrypted = $1,
                    status = 'online',
                    last_healthcheck_at = now()
                WHERE id = $2::uuid
                """,
                encrypted_creds,
                conn_id,
            )
        else:
            inserted = await conn.fetchrow(
                """
                INSERT INTO channel_connections (
                    organization_id, agent_id, external_id, name, kind, channel_type,
                    protocol, credentials_encrypted, access_mode, status, last_healthcheck_at
                )
                VALUES (
                    $1::uuid, $2::uuid, 'ch-telegram', 'Telegram Bot API', 'channel', 'telegram',
                    'Bot API / Webhook', $3, 'read-write', 'online', now()
                )
                RETURNING id
                """,
                org_uuid,
                agent_id,
                encrypted_creds,
            )
            conn_id = inserted["id"]

        await conn.execute(
            """
            INSERT INTO audit_logs (
                organization_id, actor_type, actor_id, action, target_id, ip_address, metadata_json
            )
            VALUES ($1::uuid, $2, $3, $4, $5, $6, $7::jsonb)
            """,
            org_uuid,
            "suntra_admin",
            user.email,
            "ops.telegram_configured",
            str(conn_id),
            ip_address,
            {
                "agentId": str(agent_id),
                "connectionId": str(conn_id),
                "botUsername": body.botUsername or "",
            },
        )

    return TelegramChannelConfigResponse(
        connectionId=str(conn_id),
        agentId=str(agent_id),
        webhookPath=f"/api/v1/webhooks/telegram/{agent_id}",
        status="online",
    )
