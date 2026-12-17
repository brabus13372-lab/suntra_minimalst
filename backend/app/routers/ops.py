from __future__ import annotations

import ipaddress
import json
import re
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request, status

from app.db import admin_conn
from app.deps import (
    CurrentUser,
    get_client_ip,
    parse_jsonb,
    require_suntra_admin,
)
from app.schemas import (
    OpsCreateOrgRequest,
    OpsImportConfigRequest,
    OpsImportConfigResponse,
    OpsInviteCreateRequest,
    OpsInviteResponseModel,
    OpsOrganizationSummaryModel,
    PortalAuditLogItemModel,
)
from app.security import encrypt_secret, hash_token

router = APIRouter(prefix="/api/v1/ops", tags=["ops"])

CYRILLIC_TRANSLIT: dict[str, str] = {
    "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "е": "e", "ё": "e",
    "ж": "zh", "з": "z", "и": "i", "й": "y", "к": "k", "л": "l", "м": "m",
    "н": "n", "о": "o", "п": "p", "р": "r", "с": "s", "т": "t", "у": "u",
    "ф": "f", "х": "h", "ц": "ts", "ч": "ch", "ш": "sh", "щ": "sch",
    "ъ": "", "ы": "y", "ь": "", "э": "e", "ю": "yu", "я": "ya",
}

CONTOUR_META: dict[str, tuple[str, str]] = {
    "cloud-ru-152": ("Контур А · РФ 152-ФЗ (PII-щит + ZDR)", "РФ"),
    "cloud-ru-strict": ("Строгий РФ-контур (152-ФЗ)", "РФ"),
    "dedicated-vpc": ("Dedicated VPC (РФ)", "РФ · VPC"),
    "on-premise": ("On-Premise (Закрытый контур)", "On-Premise"),
}

CHANNEL_LABELS: dict[str, tuple[str, str]] = {
    "telegram": ("Telegram Bot API", "Bot API"),
    "whatsapp": ("WhatsApp Business API", "Webhook / BSP"),
    "email": ("Корпоративная почта", "IMAP / SMTP"),
    "sip": ("SIP-телефония", "SIP / WebRTC"),
    "meetings": ("Запись встреч", "WebRTC / Bot"),
    "web-widget": ("Web-виджет", "WebSocket SDK"),
    "vk-avito": ("VK / Авито", "REST / Webhook"),
    "slack": ("Slack", "Events API"),
}

INTEGRATION_LABELS: dict[str, tuple[str, str]] = {
    "amocrm": ("amoCRM", "REST / Webhooks"),
    "bitrix24": ("Битрикс24", "REST / Webhooks"),
    "retailcrm": ("RetailCRM", "REST API"),
    "hubspot": ("HubSpot", "REST API"),
    "pipedrive": ("Pipedrive", "REST API"),
    "1c-erp": ("1С:ERP", "OData / HTTP"),
    "diadoc": ("Контур.Диадок", "REST API"),
    "dadata": ("DaData", "REST API"),
    "ocr-pdf": ("OCR / PDF", "Pipeline"),
    "moysklad": ("МойСклад", "REST API"),
    "jira": ("Jira", "REST / Webhook"),
    "notion-tasks": ("Notion", "REST API"),
    "linear": ("Linear", "GraphQL"),
    "yandex-tracker": ("Yandex Tracker", "REST API"),
    "postgresql": ("PostgreSQL", "SQL Read-Only"),
    "clickhouse": ("ClickHouse", "HTTP / SQL"),
    "google-sheets": ("Google Sheets", "REST API"),
    "yandex-metrika": ("Яндекс.Метрика", "REST API"),
    "datalens": ("Yandex DataLens", "BI Connector"),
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


def _slugify(name: str) -> str:
    translit = "".join(CYRILLIC_TRANSLIT.get(ch, ch) for ch in name.lower())
    cleaned = re.sub(r"[^a-z0-9]+", "-", translit).strip("-")
    if not cleaned:
        return f"org-{secrets.token_hex(3)}"
    return cleaned[:48].strip("-") or f"org-{secrets.token_hex(3)}"


def _bump_version(current: str) -> str:
    match = re.match(r"^v?(\d+)\.(\d+)$", current.strip())
    if match:
        major = int(match.group(1))
        minor = int(match.group(2)) + 1
        return f"v{major}.{minor}"
    return "v1.1"


async def _insert_ops_audit(
    conn: Any,
    *,
    organization_id: uuid.UUID,
    admin: CurrentUser,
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
        organization_id,
        "suntra_admin",
        admin.email,
        action,
        target_id,
        _db_ip(ip_address),
        metadata,
    )


async def _upsert_connection(
    conn: Any,
    *,
    organization_id: uuid.UUID,
    agent_id: uuid.UUID,
    external_id: str,
    name: str,
    kind: str,
    channel_type: str,
    protocol: str,
    access_mode: str,
    secret_payload: dict[str, Any],
) -> None:
    encrypted = encrypt_secret(json.dumps(secret_payload, ensure_ascii=False))
    existing = await conn.fetchrow(
        """
        SELECT id
        FROM channel_connections
        WHERE agent_id = $1::uuid AND external_id = $2
        LIMIT 1
        """,
        agent_id,
        external_id,
    )
    if existing is not None:
        await conn.execute(
            """
            UPDATE channel_connections
            SET name = $1, kind = $2, channel_type = $3, protocol = $4,
                credentials_encrypted = $5, access_mode = $6, status = 'online',
                last_healthcheck_at = now()
            WHERE id = $7::uuid
            """,
            name,
            kind,
            channel_type,
            protocol,
            encrypted,
            access_mode,
            existing["id"],
        )
    else:
        await conn.execute(
            """
            INSERT INTO channel_connections (
                organization_id, agent_id, external_id, name, kind, channel_type,
                protocol, credentials_encrypted, access_mode, status, last_healthcheck_at
            )
            VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9, 'online', now())
            """,
            organization_id,
            agent_id,
            external_id,
            name,
            kind,
            channel_type,
            protocol,
            encrypted,
            access_mode,
        )


@router.get("/organizations", response_model=list[OpsOrganizationSummaryModel])
async def list_organizations(
    admin: CurrentUser = Depends(require_suntra_admin),
) -> list[OpsOrganizationSummaryModel]:
    _ = admin
    async with admin_conn() as conn:
        rows = await conn.fetch(
            """
            SELECT
                o.id, o.slug, o.name, o.inn, o.contract_number, o.contract_status,
                o.contour_type, o.monthly_token_limit, o.log_retention_days,
                a.name AS agent_name, a.version AS agent_version, a.status AS agent_status,
                (SELECT count(*) FROM users u WHERE u.organization_id = o.id) AS users_count,
                (SELECT count(*) FROM agent_cases ac WHERE ac.organization_id = o.id) AS cases_count,
                (SELECT count(*) FROM conversations c WHERE c.organization_id = o.id) AS dialogs_count
            FROM organizations o
            LEFT JOIN LATERAL (
                SELECT name, version, status
                FROM agents
                WHERE organization_id = o.id
                ORDER BY created_at ASC
                LIMIT 1
            ) a ON true
            ORDER BY o.created_at DESC
            """
        )

    return [
        OpsOrganizationSummaryModel(
            id=str(r["id"]),
            slug=str(r["slug"]),
            name=str(r["name"]),
            inn=str(r["inn"]),
            contractNumber=str(r["contract_number"]),
            contractStatus=str(r["contract_status"]),
            contourType=str(r["contour_type"]),
            monthlyTokenLimit=int(r["monthly_token_limit"]),
            logRetentionDays=int(r["log_retention_days"]),
            agentName=str(r["agent_name"]) if r["agent_name"] is not None else None,
            agentVersion=str(r["agent_version"]) if r["agent_version"] is not None else None,
            agentStatus=str(r["agent_status"]) if r["agent_status"] is not None else None,
            usersCount=int(r["users_count"]),
            casesCount=int(r["cases_count"]),
            dialogsCount=int(r["dialogs_count"]),
        )
        for r in rows
    ]


@router.post("/organizations", response_model=OpsOrganizationSummaryModel)
async def create_organization(
    body: OpsCreateOrgRequest,
    request: Request,
    admin: CurrentUser = Depends(require_suntra_admin),
) -> OpsOrganizationSummaryModel:
    ip = get_client_ip(request)
    base_slug = _slugify(body.name)
    contour_label, storage_region = CONTOUR_META.get(
        body.contourType,
        ("Контур А · РФ 152-ФЗ (PII-щит + ZDR)", "РФ"),
    )

    async with admin_conn() as conn:
        async with conn.transaction():
            slug = base_slug
            if await conn.fetchrow("SELECT 1 FROM organizations WHERE slug = $1", slug):
                slug = f"{base_slug}-{secrets.token_hex(2)}"

            org = await conn.fetchrow(
                """
                INSERT INTO organizations (
                    slug, name, inn, contract_number, contract_status, contour_type, log_retention_days
                )
                VALUES ($1, $2, $3, $4, 'active', $5, $6)
                RETURNING id, slug, name, inn, contract_number, contract_status, contour_type,
                          monthly_token_limit, log_retention_days
                """,
                slug,
                body.name.strip(),
                body.inn.strip(),
                body.contractNumber.strip(),
                body.contourType,
                body.logRetentionDays,
            )

            functions_default = [
                "Обработка входящих обращений по корпоративному регламенту",
                "Автоматическое маскирование ПДн перед отправкой в LLM (152-ФЗ)",
                "Эскалация нестандартных и пограничных запросов на ответственного менеджера",
            ]
            hard_limits_default = [
                {"label": "Режим HITL", "value": "Critical Gate"},
                {"label": "Хранение логов", "value": f"{body.logRetentionDays} дней · {storage_region}"},
            ]
            kpi_default = {
                "7d": {
                    "dialogsTotal": 0,
                    "resolvedByAiPct": 0,
                    "escalationsCount": 0,
                    "medianResponseSec": 0.0,
                },
                "30d": {
                    "dialogsTotal": 0,
                    "resolvedByAiPct": 0,
                    "escalationsCount": 0,
                    "medianResponseSec": 0.0,
                },
            }
            privacy_default = {
                "storageRegion": storage_region,
                "aiTrainingDisabled": True,
                "piiShieldEnabled": True,
                "contourLabel": contour_label,
                "llmPolicyNote": f"Хранение: {storage_region} · Обучение ИИ: Откл · PII-щит: Вкл",
            }
            model_routing_default = {"defaultTier": "enterprise-balanced"}

            agent = await conn.fetchrow(
                """
                INSERT INTO agents (
                    organization_id, profile_code, profile_short_label, profile_tagline,
                    name, version, status, role_summary, functions_json, hard_limits_json,
                    kpi_json, config_json, model_routing_json, privacy_policy_json
                )
                VALUES (
                    $1::uuid, 'sales-b2b', $2, $3, $4, 'v1.0', 'active', $5,
                    $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb, $10::jsonb, $11::jsonb
                )
                RETURNING id, name, version, status
                """,
                org["id"],
                body.agentName.strip(),
                f"{body.name.strip()} · {contour_label}",
                body.agentName.strip(),
                f"Корпоративный ИИ-агент для {body.name.strip()}.",
                functions_default,
                hard_limits_default,
                kpi_default,
                {},
                model_routing_default,
                privacy_default,
            )

            await conn.execute(
                """
                INSERT INTO agent_versions (
                    organization_id, agent_id, version, config_json, model_routing_json, changelog, created_by
                )
                VALUES ($1::uuid, $2::uuid, 'v1.0', $3::jsonb, $4::jsonb, $5, $6)
                """,
                org["id"],
                agent["id"],
                {},
                model_routing_default,
                "Initial organization & agent provisioning",
                admin.user_id,
            )

            await _insert_ops_audit(
                conn,
                organization_id=org["id"],
                admin=admin,
                action="ops.org_created",
                target_id=str(org["id"]),
                ip_address=ip,
                metadata={
                    "slug": str(org["slug"]),
                    "name": str(org["name"]),
                    "inn": str(org["inn"]),
                    "contractNumber": str(org["contract_number"]),
                },
            )

    return OpsOrganizationSummaryModel(
        id=str(org["id"]),
        slug=str(org["slug"]),
        name=str(org["name"]),
        inn=str(org["inn"]),
        contractNumber=str(org["contract_number"]),
        contractStatus=str(org["contract_status"]),
        contourType=str(org["contour_type"]),
        monthlyTokenLimit=int(org["monthly_token_limit"]),
        logRetentionDays=int(org["log_retention_days"]),
        agentName=str(agent["name"]),
        agentVersion=str(agent["version"]),
        agentStatus=str(agent["status"]),
        usersCount=0,
        casesCount=0,
        dialogsCount=0,
    )


@router.post(
    "/organizations/{org_id}/import-config",
    response_model=OpsImportConfigResponse,
)
async def import_agent_config(
    org_id: str,
    body: OpsImportConfigRequest,
    request: Request,
    admin: CurrentUser = Depends(require_suntra_admin),
) -> OpsImportConfigResponse:
    org_uuid = _parse_uuid(org_id)
    if org_uuid is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Organization not found")

    ip = get_client_ip(request)
    cfg = body.config if isinstance(body.config, dict) else {}
    intelligence = cfg.get("intelligence") if isinstance(cfg.get("intelligence"), dict) else {}
    security = cfg.get("security") if isinstance(cfg.get("security"), dict) else {}
    channels = cfg.get("channels") if isinstance(cfg.get("channels"), list) else []
    integrations = cfg.get("integrations") if isinstance(cfg.get("integrations"), list) else []
    integration_access = (
        cfg.get("integrationAccess") if isinstance(cfg.get("integrationAccess"), dict) else {}
    )
    custom_connectors = (
        cfg.get("customConnectors") if isinstance(cfg.get("customConnectors"), list) else []
    )

    async with admin_conn() as conn:
        async with conn.transaction():
            agent = await conn.fetchrow(
                """
                SELECT id, name, version, role_summary, functions_json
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

            new_name = body.agentName.strip() if body.agentName and body.agentName.strip() else str(agent["name"])
            new_version = (
                body.version.strip()
                if body.version and body.version.strip()
                else _bump_version(str(agent["version"]))
            )

            custom_role = str(intelligence.get("customRole") or "").strip()
            system_prompt = str(intelligence.get("systemPrompt") or "").strip()
            role_summary = (
                custom_role
                or (system_prompt[:280] if system_prompt else "")
                or str(agent["role_summary"])
            )

            rag_sources = (
                intelligence.get("ragSources")
                if isinstance(intelligence.get("ragSources"), list)
                else []
            )
            functions_list: list[str] = []
            if channels:
                functions_list.append(f"Подключённые каналы коммуникации: {', '.join(str(c) for c in channels)}")
            if rag_sources:
                functions_list.append(f"Индексированные источники знаний (RAG): {', '.join(str(r) for r in rag_sources)}")
            if integrations:
                functions_list.append(f"Интеграции с корпоративными системами: {', '.join(str(i) for i in integrations)}")
            if not functions_list:
                existing_funcs = parse_jsonb(agent["functions_json"], [])
                functions_list = (
                    [str(f) for f in existing_funcs]
                    if isinstance(existing_funcs, list)
                    else ["Обработка запросов по корпоративному регламенту"]
                )

            max_discount = security.get("maxDiscountPct", 5)
            hitl_mode = str(security.get("hitlMode", "critical-gate"))
            escalation_sla = str(security.get("escalationSla", "15s"))
            retention_days = int(security.get("logRetentionDays", 90))
            contour_id = str(security.get("deploymentContour", "cloud-ru-152"))
            contour_label, storage_region = CONTOUR_META.get(
                contour_id,
                ("Контур А · РФ 152-ФЗ (PII-щит + ZDR)", "РФ"),
            )
            pii_masking = bool(security.get("piiMasking", True))

            hard_limits = [
                {"label": "Макс. скидка", "value": f"{max_discount}%"},
                {"label": "Режим HITL", "value": hitl_mode},
                {"label": "SLA эскалации", "value": escalation_sla},
                {"label": "Хранение логов", "value": f"{retention_days} дней · {storage_region}"},
            ]
            privacy_policy = {
                "storageRegion": storage_region,
                "aiTrainingDisabled": True,
                "piiShieldEnabled": pii_masking,
                "contourLabel": contour_label,
                "llmPolicyNote": (
                    f"Хранение: {storage_region} · Обучение ИИ: Откл · "
                    f"PII-щит: {'Вкл' if pii_masking else 'Откл'}"
                ),
            }
            model_routing = {
                "llmClass": str(intelligence.get("llmClass", "enterprise-balanced")),
                "voiceEngine": str(intelligence.get("voiceEngine", "disabled")),
                "indexSync": str(intelligence.get("indexSync", "realtime-webhook")),
            }

            await conn.execute(
                """
                UPDATE agents
                SET name = $1,
                    version = $2,
                    role_summary = $3,
                    functions_json = $4::jsonb,
                    hard_limits_json = $5::jsonb,
                    config_json = $6::jsonb,
                    model_routing_json = $7::jsonb,
                    privacy_policy_json = $8::jsonb,
                    updated_at = now()
                WHERE id = $9::uuid
                """,
                new_name,
                new_version,
                role_summary,
                functions_list,
                hard_limits,
                cfg,
                model_routing,
                privacy_policy,
                agent["id"],
            )

            await conn.execute(
                """
                INSERT INTO agent_versions (
                    organization_id, agent_id, version, config_json, model_routing_json, changelog, created_by
                )
                VALUES ($1::uuid, $2::uuid, $3, $4::jsonb, $5::jsonb, $6, $7)
                """,
                org_uuid,
                agent["id"],
                new_version,
                cfg,
                model_routing,
                body.changelog or "Imported configuration from Suntra Constructor",
                admin.user_id,
            )

            for ch in channels:
                ch_id = str(ch).strip()
                if not ch_id:
                    continue
                label, protocol = CHANNEL_LABELS.get(ch_id, (ch_id, "Webhook / API"))
                await _upsert_connection(
                    conn,
                    organization_id=org_uuid,
                    agent_id=agent["id"],
                    external_id=f"ch-{ch_id}",
                    name=label,
                    kind="channel",
                    channel_type=ch_id,
                    protocol=protocol,
                    access_mode="read-write",
                    secret_payload={"channel": ch_id, "configuredBy": admin.email},
                )

            for integ in integrations:
                int_id = str(integ).strip()
                if not int_id:
                    continue
                label, protocol = INTEGRATION_LABELS.get(int_id, (int_id, "REST API"))
                raw_mode = integration_access.get(int_id, "read-only")
                access_mode = "read-write" if raw_mode == "read-write" else "read-only"
                await _upsert_connection(
                    conn,
                    organization_id=org_uuid,
                    agent_id=agent["id"],
                    external_id=f"int-{int_id}",
                    name=label,
                    kind="integration",
                    channel_type=int_id,
                    protocol=protocol,
                    access_mode=access_mode,
                    secret_payload={"integration": int_id, "accessMode": access_mode},
                )

            for cc in custom_connectors:
                if not isinstance(cc, dict):
                    continue
                cc_name = str(cc.get("name") or "").strip()
                if not cc_name:
                    continue
                cc_id = str(cc.get("id") or _slugify(cc_name))
                access_mode = "read-write" if cc.get("accessMode") == "read-write" else "read-only"
                await _upsert_connection(
                    conn,
                    organization_id=org_uuid,
                    agent_id=agent["id"],
                    external_id=f"custom-{cc_id}",
                    name=cc_name,
                    kind="integration",
                    channel_type="custom",
                    protocol=str(cc.get("protocol") or "REST"),
                    access_mode=access_mode,
                    secret_payload={
                        "endpoint": str(cc.get("endpoint") or ""),
                        "authType": str(cc.get("authType") or "Bearer / API Key"),
                    },
                )

            cases_count = int(
                await conn.fetchval(
                    "SELECT count(*) FROM agent_cases WHERE organization_id = $1::uuid",
                    org_uuid,
                )
                or 0
            )
            if cases_count == 0:
                default_cases = [
                    (
                        "CASE-01",
                        "Стандартная консультация по регламенту",
                        "standard",
                        "Типовой запрос клиента о продуктах, ценах или условиях работы.",
                        "Формирует ответ строго по базе знаний (RAG) без выхода за лимиты.",
                        "Без эскалации при наличии ответа в регламенте.",
                        model_routing["llmClass"],
                        12,
                        ["Подскажите актуальные условия и сроки поставки?"],
                    ),
                    (
                        "CASE-02",
                        "Превышение лимитов / согласование скидки",
                        "guardrail",
                        f"Запрос скидки свыше {max_discount}% или индивидуальных условий.",
                        "Блокирует автоматическое подтверждение и передаёт черновик на HITL-апрув.",
                        f"Critical Gate: согласование руководителем (SLA {escalation_sla}).",
                        model_routing["llmClass"],
                        3,
                        [f"Можете согласовать скидку {int(max_discount) + 5}% при оплате сегодня?"],
                    ),
                    (
                        "CASE-03",
                        "Запрос оператора или негативный сценарий",
                        "escalation",
                        "Прямое требование живого специалиста или претензия.",
                        "Останавливает автоответы и передаёт контекст оператору.",
                        f"Handoff на специалиста в течение {escalation_sla}.",
                        model_routing["llmClass"],
                        2,
                        ["Соедините, пожалуйста, с живым менеджером."],
                    ),
                ]
                for (
                    code,
                    title,
                    category,
                    trigger_desc,
                    behavior,
                    esc_action,
                    tier,
                    hits,
                    prompts,
                ) in default_cases:
                    await conn.execute(
                        """
                        INSERT INTO agent_cases (
                            organization_id, agent_id, code, title, category,
                            trigger_description, behavior_instructions, escalation_action,
                            target_model_tier, hit_count, sample_prompts_json, is_active
                        )
                        VALUES (
                            $1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, true
                        )
                        """,
                        org_uuid,
                        agent["id"],
                        code,
                        title,
                        category,
                        trigger_desc,
                        behavior,
                        esc_action,
                        tier,
                        hits,
                        prompts,
                    )
                cases_count = len(default_cases)

            connections_count = int(
                await conn.fetchval(
                    "SELECT count(*) FROM channel_connections WHERE agent_id = $1::uuid",
                    agent["id"],
                )
                or 0
            )

            await _insert_ops_audit(
                conn,
                organization_id=org_uuid,
                admin=admin,
                action="ops.import_config",
                target_id=str(agent["id"]),
                ip_address=ip,
                metadata={
                    "version": new_version,
                    "casesCount": cases_count,
                    "connectionsCount": connections_count,
                },
            )

    return OpsImportConfigResponse(
        agentId=str(agent["id"]),
        version=new_version,
        casesCount=cases_count,
        connectionsCount=connections_count,
    )


@router.post(
    "/organizations/{org_id}/invites",
    response_model=OpsInviteResponseModel,
)
async def create_invite(
    org_id: str,
    body: OpsInviteCreateRequest,
    request: Request,
    admin: CurrentUser = Depends(require_suntra_admin),
) -> OpsInviteResponseModel:
    org_uuid = _parse_uuid(org_id)
    if org_uuid is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Organization not found")

    ip = get_client_ip(request)
    email = body.email.strip().lower()
    full_name = body.fullName.strip()
    raw_token = secrets.token_urlsafe(32)
    token_digest = hash_token(raw_token)
    expires_at = datetime.now(timezone.utc) + timedelta(days=7)

    async with admin_conn() as conn:
        async with conn.transaction():
            org = await conn.fetchrow(
                "SELECT id FROM organizations WHERE id = $1::uuid LIMIT 1",
                org_uuid,
            )
            if org is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Organization not found",
                )

            invite = await conn.fetchrow(
                """
                INSERT INTO user_invites (
                    organization_id, email, full_name, role, token_hash, invited_by, expires_at
                )
                VALUES ($1::uuid, $2, $3, $4, $5, $6, $7)
                RETURNING id, expires_at
                """,
                org_uuid,
                email,
                full_name,
                body.role,
                token_digest,
                admin.user_id,
                expires_at,
            )

            await _insert_ops_audit(
                conn,
                organization_id=org_uuid,
                admin=admin,
                action="ops.invite_created",
                target_id=str(invite["id"]),
                ip_address=ip,
                metadata={"email": email, "role": body.role},
            )

    return OpsInviteResponseModel(
        inviteId=str(invite["id"]),
        email=email,
        role=body.role,
        token=raw_token,
        invitePath=f"/portal/login?invite={raw_token}",
        expiresAt=invite["expires_at"].isoformat(),
    )


@router.get("/audit", response_model=list[PortalAuditLogItemModel])
async def list_ops_audit_logs(
    admin: CurrentUser = Depends(require_suntra_admin),
) -> list[PortalAuditLogItemModel]:
    _ = admin
    async with admin_conn() as conn:
        rows = await conn.fetch(
            """
            SELECT id, actor_type, actor_id, action, target_id, ip_address, metadata_json, created_at
            FROM audit_logs
            ORDER BY created_at DESC
            LIMIT 100
            """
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
