from __future__ import annotations

import argparse
import asyncio
import json
import logging
import uuid
from dataclasses import dataclass
from typing import Any

import httpx

from app.config import get_settings
from app.db import admin_conn, close_db_pool, init_db_pool
from app.security import decrypt_secret

logger = logging.getLogger(__name__)


_ATTACHMENT_KEYS: tuple[str, ...] = (
    "photo",
    "document",
    "voice",
    "audio",
    "video",
    "video_note",
    "sticker",
)

_ATTACHMENT_UNSUPPORTED_REPLY = (
    "Спасибо! Я получил ваше вложение, но сейчас умею обрабатывать только текстовые сообщения. "
    "Я уже передал обращение ответственному менеджеру — специалист посмотрит файл и свяжется с вами."
)


@dataclass(slots=True)
class TelegramIncomingMessage:
    """Normalized fields extracted from a Telegram Bot API Update payload."""

    chat_id: int | str
    message_id: int | str
    text: str
    sender_name: str
    attachment_type: str | None = None


def extract_telegram_message(update: dict[str, Any]) -> TelegramIncomingMessage | None:
    """Extract chat_id, message_id, text, sender_name, and attachment_type from a Telegram Update dict."""
    raw_msg = update.get("message")
    if not isinstance(raw_msg, dict):
        raw_msg = update.get("edited_message")
    if not isinstance(raw_msg, dict):
        return None

    chat = raw_msg.get("chat")
    if not isinstance(chat, dict):
        return None
    chat_id = chat.get("id")
    message_id = raw_msg.get("message_id")
    if chat_id is None or message_id is None:
        return None

    raw_text = raw_msg.get("text")
    if not isinstance(raw_text, str) or not raw_text.strip():
        raw_caption = raw_msg.get("caption")
        raw_text = raw_caption if isinstance(raw_caption, str) else ""
    text = raw_text.strip()

    attachment_type: str | None = None
    for key in _ATTACHMENT_KEYS:
        if raw_msg.get(key):
            attachment_type = key
            break

    if not text and attachment_type is None:
        return None

    sender = raw_msg.get("from")
    sender_dict = sender if isinstance(sender, dict) else {}
    first = str(sender_dict.get("first_name") or "").strip()
    last = str(sender_dict.get("last_name") or "").strip()
    username = str(sender_dict.get("username") or "").strip()

    full_name = " ".join(part for part in (first, last) if part)
    if full_name:
        sender_name = full_name
    elif username:
        sender_name = f"@{username}"
    else:
        sender_name = f"Telegram {chat_id}"

    return TelegramIncomingMessage(
        chat_id=chat_id,
        message_id=message_id,
        text=text,
        sender_name=sender_name,
        attachment_type=attachment_type,
    )


def _split_telegram_text(text: str, max_len: int = 3800) -> list[str]:
    """Split a long Telegram message on paragraph, line, or space boundaries."""
    if max_len < 1:
        raise ValueError("max_len must be >= 1")
    cleaned = text.strip()
    if not cleaned:
        return []
    if len(cleaned) <= max_len:
        return [cleaned]

    chunks: list[str] = []
    remaining = cleaned
    while len(remaining) > max_len:
        split_at = -1
        sep_len = 0
        for sep in ("\n\n", "\n", " "):
            idx = remaining.rfind(sep, 0, max_len + len(sep))
            if idx > 0:
                split_at = idx
                sep_len = len(sep)
                break

        if split_at > 0:
            chunk = remaining[:split_at].rstrip()
            remaining = remaining[split_at + sep_len :].lstrip()
        else:
            chunk = remaining[:max_len]
            remaining = remaining[max_len:]

        if chunk:
            chunks.append(chunk)

    if remaining:
        chunks.append(remaining)
    return chunks


async def send_telegram_message(bot_token: str, chat_id: str | int, text: str) -> bool:
    """Send an outbound reply via Telegram Bot API sendMessage."""
    settings = get_settings()
    token = bot_token.strip()
    if not settings.telegram_send_enabled or not token:
        return False

    chunks = _split_telegram_text(text)
    if not chunks:
        return False

    url = f"{settings.telegram_api_base.rstrip('/')}/bot{token}/sendMessage"
    async with httpx.AsyncClient(timeout=10.0) as client:
        for chunk in chunks:
            delivered = False
            for attempt in range(2):
                try:
                    response = await client.post(
                        url,
                        json={"chat_id": chat_id, "text": chunk},
                    )
                    if response.status_code == 200:
                        delivered = True
                        break
                    logger.warning(
                        "Telegram sendMessage failed with status %s (attempt %s): %s",
                        response.status_code,
                        attempt + 1,
                        response.text[:200],
                    )
                    if response.status_code < 500 or attempt == 1:
                        return False
                except httpx.RequestError as exc:
                    logger.warning(
                        "Telegram sendMessage request error (attempt %s): %s",
                        attempt + 1,
                        exc,
                    )
                    if attempt == 1:
                        return False
                except Exception as exc:
                    logger.warning("Telegram sendMessage unexpected error: %s", exc)
                    return False
                await asyncio.sleep(0.5)
            if not delivered:
                return False
    return True


async def set_telegram_webhook(
    bot_token: str,
    webhook_url: str,
    secret_token: str,
) -> dict[str, Any]:
    """Configure Telegram Bot API setWebhook for an agent."""
    settings = get_settings()
    token = bot_token.strip()
    url = f"{settings.telegram_api_base.rstrip('/')}/bot{token}/setWebhook"
    async with httpx.AsyncClient(timeout=10.0) as client:
        response = await client.post(
            url,
            json={"url": webhook_url, "secret_token": secret_token},
        )
        response.raise_for_status()
        payload = response.json()
        return dict(payload) if isinstance(payload, dict) else {"result": payload}


def _truncate_text(value: str, limit: int = 400) -> str:
    cleaned = value.strip()
    if len(cleaned) <= limit:
        return cleaned
    return cleaned[: limit - 1].rstrip() + "…"


async def get_agent_telegram_token(agent_uuid: uuid.UUID) -> str:
    """Resolve decrypted Telegram bot token for an agent, falling back to env token."""
    settings = get_settings()
    fallback = settings.telegram_bot_token.strip()
    try:
        async with admin_conn() as conn:
            row = await conn.fetchrow(
                """
                SELECT credentials_encrypted
                FROM channel_connections
                WHERE agent_id = $1::uuid AND channel_type = 'telegram'
                LIMIT 1
                """,
                agent_uuid,
            )
    except Exception as exc:
        logger.warning("Failed to query Telegram channel for agent %s: %s", agent_uuid, exc)
        return fallback

    if row is None or not row["credentials_encrypted"]:
        return fallback

    try:
        decrypted = decrypt_secret(str(row["credentials_encrypted"]))
        creds = json.loads(decrypted)
        if isinstance(creds, dict):
            token = str(creds.get("bot_token") or "").strip()
            is_placeholder = (
                not token
                or "TEST_TOKEN" in token
                or "AAFake" in token
                or "DUMMY" in token.upper()
                or token.startswith(("987654321:", "123456:"))
            )
            if not is_placeholder:
                return token
    except Exception as exc:
        logger.warning("Failed to decrypt Telegram token for agent %s: %s", agent_uuid, exc)

    return fallback


async def notify_manager_escalation(
    bot_token: str,
    manager_chat_id: str,
    *,
    agent_name: str,
    sender_name: str,
    case_code: str,
    case_title: str,
    reason: str,
    original_text: str,
    draft_reply: str,
    conversation_id: str,
) -> bool:
    """Send a Russian HITL/escalation notification to the manager/ROP chat."""
    target_chat = manager_chat_id.strip()
    if not bot_token.strip() or not target_chat:
        return False

    msg = (
        f"🚨 Требуется согласование / эскалация ({agent_name})\n\n"
        f"Клиент: {sender_name}\n"
        f"Кейс: {case_code} — {case_title}\n"
        f"Причина: {reason}\n"
        f"Диалог ID: {conversation_id}\n\n"
        f"Входящее сообщение:\n{_truncate_text(original_text, 400)}\n\n"
        f"Черновик ответа:\n{_truncate_text(draft_reply, 400)}\n\n"
        "Откройте /portal для подтверждения или перехвата диалога."
    )
    return await send_telegram_message(bot_token, target_chat, msg)


async def _resolve_default_agent_uuid() -> uuid.UUID:
    """Select the primary active sales-b2b agent (or first active agent) for polling."""
    async with admin_conn() as conn:
        row = await conn.fetchrow(
            """
            SELECT id
            FROM agents
            WHERE status = 'active'
            ORDER BY (profile_code = 'sales-b2b') DESC, created_at ASC
            LIMIT 1
            """
        )
        if row is None:
            row = await conn.fetchrow(
                """
                SELECT id
                FROM agents
                ORDER BY (profile_code = 'sales-b2b') DESC, created_at ASC
                LIMIT 1
                """
            )
    if row is None:
        raise RuntimeError("No agents found in database for Telegram polling")
    return row["id"]


async def _load_telegram_agent_credentials(agent_uuid: uuid.UUID) -> tuple[str, str]:
    """Load organization_id and usable bot_token for an agent's Telegram channel."""
    async with admin_conn() as conn:
        row = await conn.fetchrow(
            """
            SELECT organization_id
            FROM agents
            WHERE id = $1::uuid
            LIMIT 1
            """,
            agent_uuid,
        )
    if row is None:
        raise RuntimeError(f"Agent {agent_uuid} not found")

    bot_token = await get_agent_telegram_token(agent_uuid)
    if not bot_token:
        raise RuntimeError(f"Missing Telegram bot_token for agent {agent_uuid}")

    return str(row["organization_id"]), bot_token


async def run_telegram_polling(agent_id: str | None = None) -> None:
    """Long-poll Telegram getUpdates and dispatch messages to the orchestrator."""
    from app.orchestrator import orchestrator

    settings = get_settings()
    await init_db_pool()
    resolved_agent_id = agent_id or "auto"
    try:
        agent_uuid = (
            uuid.UUID(agent_id) if agent_id else await _resolve_default_agent_uuid()
        )
        resolved_agent_id = str(agent_uuid)
        org_id, bot_token = await _load_telegram_agent_credentials(agent_uuid)
        api_base = settings.telegram_api_base.rstrip("/")
        delete_webhook_url = f"{api_base}/bot{bot_token}/deleteWebhook"
        get_updates_url = f"{api_base}/bot{bot_token}/getUpdates"
        offset: int | None = None

        async with httpx.AsyncClient(timeout=35.0) as client:
            try:
                del_resp = await client.post(
                    delete_webhook_url,
                    json={"drop_pending_updates": False},
                )
                if del_resp.status_code != 200:
                    logger.warning(
                        "Telegram deleteWebhook returned %s: %s",
                        del_resp.status_code,
                        del_resp.text[:200],
                    )
            except Exception as exc:
                logger.warning("Telegram deleteWebhook request error: %s", exc)

            logger.info("Telegram polling started for agent %s", agent_uuid)
            while True:
                try:
                    params: dict[str, Any] = {"timeout": 25}
                    if offset is not None:
                        params["offset"] = offset

                    response = await client.get(get_updates_url, params=params)
                    if response.status_code != 200:
                        logger.warning(
                            "Telegram getUpdates returned %s: %s",
                            response.status_code,
                            response.text[:200],
                        )
                        await asyncio.sleep(2.0)
                        continue

                    data = response.json()
                    updates = data.get("result") if isinstance(data, dict) else None
                    if not isinstance(updates, list):
                        await asyncio.sleep(1.0)
                        continue

                    for update in updates:
                        if not isinstance(update, dict):
                            continue
                        update_id = update.get("update_id")
                        if isinstance(update_id, int):
                            offset = max(offset or 0, update_id + 1)

                        incoming = extract_telegram_message(update)
                        if incoming is None:
                            continue

                        if incoming.attachment_type and not incoming.text:
                            await send_telegram_message(
                                bot_token,
                                incoming.chat_id,
                                _ATTACHMENT_UNSUPPORTED_REPLY,
                            )
                            if (
                                settings.telegram_send_enabled
                                and settings.telegram_manager_chat_id.strip()
                            ):
                                await notify_manager_escalation(
                                    bot_token,
                                    settings.telegram_manager_chat_id.strip(),
                                    agent_name=resolved_agent_id,
                                    sender_name=incoming.sender_name,
                                    case_code="ATTACHMENT",
                                    case_title="Входящее вложение",
                                    reason=f"Клиент отправил вложение ({incoming.attachment_type}) без текста",
                                    original_text=f"[Вложение: {incoming.attachment_type}]",
                                    draft_reply="Автоответ не формировался; требуется участие менеджера.",
                                    conversation_id=f"tg:{incoming.chat_id}",
                                )
                            continue

                        if incoming.text.strip().startswith("/start"):
                            await send_telegram_message(
                                bot_token,
                                incoming.chat_id,
                                (
                                    "Здравствуйте! Я ИИ-ассистент Suntra.\n"
                                    "Напишите ваш вопрос — помогу с условиями поставки, прайсом, статусом заказа или консультацией."
                                ),
                            )
                            continue

                        result = await orchestrator.handle_incoming_message(
                            organization_id=org_id,
                            agent_id=str(agent_uuid),
                            channel_type="telegram",
                            external_chat_id=str(incoming.chat_id),
                            external_message_id=f"tg:{incoming.chat_id}:{incoming.message_id}",
                            sender_name=incoming.sender_name,
                            text=incoming.text,
                        )
                        if result.get("status") == "human_takeover":
                            continue
                        if result.get("status") == "ok" and result.get("replyText"):
                            await send_telegram_message(
                                bot_token,
                                incoming.chat_id,
                                str(result["replyText"]),
                            )
                        elif (
                            result.get("status") == "awaiting_approval"
                            and settings.telegram_send_enabled
                        ):
                            await send_telegram_message(
                                bot_token,
                                incoming.chat_id,
                                "Ваш запрос передан ответственному менеджеру на согласование. Мы вернёмся с ответом в ближайшее время.",
                            )
                except (asyncio.CancelledError, KeyboardInterrupt):
                    raise
                except Exception as exc:
                    logger.warning("Telegram polling error: %s", exc)
                    await asyncio.sleep(2.0)
    except (asyncio.CancelledError, KeyboardInterrupt):
        logger.info("Telegram polling stopped for agent %s", resolved_agent_id)
    finally:
        await close_db_pool()


def _parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Run Telegram Bot API polling for a Suntra agent")
    parser.add_argument(
        "--agent-id",
        required=False,
        default=None,
        help="Target agent UUID (optional; auto-selects active sales-b2b agent if omitted)",
    )
    return parser.parse_args()


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    args = _parse_args()
    try:
        asyncio.run(run_telegram_polling(args.agent_id))
    except KeyboardInterrupt:
        pass
