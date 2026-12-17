from __future__ import annotations

import asyncio
import json
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import asyncpg

from app.config import get_settings
from app.security import encrypt_secret, hash_password


def _uid(name: str) -> uuid.UUID:
    return uuid.uuid5(uuid.NAMESPACE_DNS, f"suntra.platform:{name}")


def _j(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False)


async def apply_migrations(admin_dsn: str) -> None:
    """Apply SQL schema and RLS policy migrations using an administrative connection."""
    migrations_dir = Path(__file__).resolve().parents[1] / "migrations"
    migration_files = [
        migrations_dir / "001_init_schema.sql",
        migrations_dir / "002_rls_policies.sql",
    ]
    conn = await asyncpg.connect(admin_dsn)
    try:
        for path in migration_files:
            sql = path.read_text(encoding="utf-8")
            await conn.execute(sql)
    finally:
        await conn.close()


async def _seed_org_bundle(
    conn: asyncpg.Connection,
    *,
    org_id: uuid.UUID,
    slug: str,
    name: str,
    inn: str,
    contract_number: str,
    contour_type: str,
    agent_id: uuid.UUID,
    profile_code: str,
    profile_short_label: str,
    profile_tagline: str,
    agent_name: str,
    agent_version: str,
    role_summary: str,
    functions: list[str],
    hard_limits: list[dict[str, str]],
    kpi: dict[str, Any],
    privacy: dict[str, Any],
    model_routing: dict[str, Any],
    connections: list[dict[str, Any]],
    cases: list[dict[str, Any]],
    dialogs: list[dict[str, Any]],
    knowledge_chunks: list[dict[str, str]],
    audit_entries: list[dict[str, Any]],
    base_time: datetime,
) -> None:
    await conn.execute(
        """
        INSERT INTO organizations (
            id, slug, name, inn, contract_number, contract_status,
            contour_type, monthly_token_limit, log_retention_days
        )
        VALUES ($1, $2, $3, $4, $5, 'active', $6, 5000000, 90)
        ON CONFLICT DO NOTHING
        """,
        org_id,
        slug,
        name,
        inn,
        contract_number,
        contour_type,
    )

    agent_config = {
        "profileCode": profile_code,
        "agentName": agent_name,
        "version": agent_version,
        "roleSummary": role_summary,
        "functions": functions,
        "hardLimits": hard_limits,
        "privacy": privacy,
    }
    await conn.execute(
        """
        INSERT INTO agents (
            id, organization_id, profile_code, profile_short_label, profile_tagline,
            name, version, status, role_summary, functions_json, hard_limits_json,
            kpi_json, config_json, model_routing_json, privacy_policy_json
        )
        VALUES (
            $1, $2, $3, $4, $5,
            $6, $7, 'active', $8, $9::jsonb, $10::jsonb,
            $11::jsonb, $12::jsonb, $13::jsonb, $14::jsonb
        )
        ON CONFLICT DO NOTHING
        """,
        agent_id,
        org_id,
        profile_code,
        profile_short_label,
        profile_tagline,
        agent_name,
        agent_version,
        role_summary,
        _j(functions),
        _j(hard_limits),
        _j(kpi),
        _j(agent_config),
        _j(model_routing),
        _j(privacy),
    )

    await conn.execute(
        """
        INSERT INTO agent_versions (
            id, organization_id, agent_id, version, config_json, model_routing_json, changelog
        )
        VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7)
        ON CONFLICT DO NOTHING
        """,
        _uid(f"agent_version:{slug}:{agent_version}"),
        org_id,
        agent_id,
        agent_version,
        _j(agent_config),
        _j(model_routing),
        f"Начальная производственная конфигурация {agent_name} {agent_version}",
    )

    for item in connections:
        await conn.execute(
            """
            INSERT INTO channel_connections (
                id, organization_id, agent_id, external_id, name, kind,
                channel_type, protocol, credentials_encrypted, access_mode, status,
                last_healthcheck_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
            ON CONFLICT DO NOTHING
            """,
            _uid(f"conn:{slug}:{item['external_id']}"),
            org_id,
            agent_id,
            item["external_id"],
            item["name"],
            item["kind"],
            item["channel_type"],
            item["protocol"],
            encrypt_secret(_j(item["secret_payload"])),
            item["access_mode"],
            item.get("status", "online"),
            base_time,
        )

    for case in cases:
        await conn.execute(
            """
            INSERT INTO agent_cases (
                id, organization_id, agent_id, code, title, category,
                trigger_description, behavior_instructions, escalation_action,
                target_model_tier, hit_count, sample_prompts_json, is_active
            )
            VALUES (
                $1, $2, $3, $4, $5, $6,
                $7, $8, $9,
                $10, $11, $12::jsonb, true
            )
            ON CONFLICT DO NOTHING
            """,
            _uid(f"case:{slug}:{case['code']}"),
            org_id,
            agent_id,
            case["code"],
            case["title"],
            case["category"],
            case["trigger"],
            case["responseAlgorithm"],
            case["escalationRule"],
            case.get("target_model_tier", "smart"),
            case["hitCount"],
            _j(case["samplePrompts"]),
        )

    for dlg_idx, dlg in enumerate(dialogs):
        conv_id = _uid(f"conv:{slug}:{dlg['external_id']}")
        conv_updated = base_time - timedelta(minutes=dlg_idx * 17)
        await conn.execute(
            """
            INSERT INTO conversations (
                id, organization_id, agent_id, external_id, channel_type,
                external_chat_id, contact_display_name, contact_meta, status,
                primary_case_code, primary_case_title, tags, sentiment,
                summary, preview, display_updated_at, started_at, updated_at
            )
            VALUES (
                $1, $2, $3, $4, $5,
                $6, $7, $8, $9,
                $10, $11, $12, $13,
                $14, $15, $16, $17, $18
            )
            ON CONFLICT DO NOTHING
            """,
            conv_id,
            org_id,
            agent_id,
            dlg["external_id"],
            dlg["channel"],
            dlg["external_chat_id"],
            dlg["contactName"],
            dlg["contactMeta"],
            dlg["status"],
            dlg["primaryCaseCode"],
            dlg["primaryCaseTitle"],
            dlg.get("tags", [dlg["primaryCaseCode"]]),
            dlg.get("sentiment", "neutral"),
            dlg.get("summary"),
            dlg["preview"],
            dlg["updatedAt"],
            conv_updated - timedelta(minutes=5),
            conv_updated,
        )

        for msg_idx, msg in enumerate(dlg["messages"]):
            msg_id = _uid(f"msg:{slug}:{msg['external_id']}")
            msg_created = conv_updated - timedelta(minutes=len(dlg["messages"]) - msg_idx)
            trace_val = _j(msg["trace"]) if msg.get("trace") is not None else None
            await conn.execute(
                """
                INSERT INTO messages (
                    id, conversation_id, organization_id, external_id, role,
                    author, display_timestamp, content, redacted_content,
                    trace_json, approval_status, created_at
                )
                VALUES (
                    $1, $2, $3, $4, $5,
                    $6, $7, $8, $9,
                    $10::jsonb, $11, $12
                )
                ON CONFLICT DO NOTHING
                """,
                msg_id,
                conv_id,
                org_id,
                msg["external_id"],
                msg["role"],
                msg["author"],
                msg["timestamp"],
                msg["content"],
                msg.get("redactedContent"),
                trace_val,
                msg.get("approvalState", "not_required"),
                msg_created,
            )

    for chunk_idx, chunk in enumerate(knowledge_chunks):
        await conn.execute(
            """
            INSERT INTO knowledge_chunks (
                id, organization_id, agent_id, source_name, chunk_text, embedding, updated_at
            )
            VALUES ($1, $2, $3, $4, $5, NULL, $6)
            ON CONFLICT DO NOTHING
            """,
            _uid(f"chunk:{slug}:{chunk_idx}"),
            org_id,
            agent_id,
            chunk["source_name"],
            chunk["chunk_text"],
            base_time,
        )

    for log_idx, entry in enumerate(audit_entries):
        await conn.execute(
            """
            INSERT INTO audit_logs (
                id, organization_id, actor_type, actor_id, action, target_id,
                ip_address, metadata_json, created_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)
            ON CONFLICT DO NOTHING
            """,
            _uid(f"audit:{slug}:{log_idx}"),
            org_id,
            entry["actor_type"],
            entry["actor_id"],
            entry["action"],
            entry.get("target_id"),
            entry.get("ip_address", "127.0.0.1"),
            _j(entry.get("metadata", {})),
            base_time - timedelta(minutes=log_idx * 10),
        )


def _sales_b2b_data() -> dict[str, Any]:
    return {
        "slug": "sales-b2b",
        "name": "ООО «Вектор Промышленные Поставки»",
        "inn": "7708412930",
        "contract_number": "№ СТ-2026/041",
        "contour_type": "cloud-ru-152",
        "profile_code": "sales-b2b",
        "profile_short_label": "Сборка A · Продажи B2B",
        "profile_tagline": "Продажи B2B · Контур А (PII-щит)",
        "agent_name": "Suntra Sales Qual",
        "agent_version": "v1.4",
        "role_summary": (
            "Квалифицирует входящие B2B-запросы в Telegram и Web-виджете, рассчитывает коммерческие "
            "предложения по актуальному прайсу, фиксирует сделки в amoCRM и блокирует запросы на "
            "скидки выше 5% через Critical Gate."
        ),
        "functions": [
            "Расчёт предварительной стоимости по прайсу и объёму партии с учётом градации до 5%",
            "Квалификация входящего лида по номенклатуре, бюджету и плановым срокам отгрузки",
            "Автоматическое создание и обновление сделок и карточек контактов в amoCRM",
            "Эскалация на менеджера при запросе скидки > 5%, отсрочки или нестандартного договора",
        ],
        "hard_limits": [
            {"label": "Макс. скидка", "value": "5%"},
            {"label": "Режим HITL", "value": "Critical Gate (скидки > 5% и договор)"},
            {"label": "SLA эскалации", "value": "≤ 15 сек"},
            {"label": "Хранение логов", "value": "90 дней · РФ"},
        ],
        "kpi": {
            "7d": {
                "dialogsTotal": 148,
                "resolvedByAiPct": 84,
                "escalationsCount": 19,
                "medianResponseSec": 1.4,
            },
            "30d": {
                "dialogsTotal": 612,
                "resolvedByAiPct": 86,
                "escalationsCount": 74,
                "medianResponseSec": 1.3,
            },
        },
        "privacy": {
            "storageRegion": "РФ",
            "aiTrainingDisabled": True,
            "piiShieldEnabled": True,
            "contourLabel": "Контур А · PII-щит + ZDR",
            "llmPolicyNote": "Хранение: РФ · Обучение ИИ: Откл · PII-щит: Вкл",
        },
        "model_routing": {
            "tier": "RU Cloud LLM · Контур А (ZDR)",
            "zdr": True,
            "piiMasking": True,
        },
        "connections": [
            {
                "external_id": "sales-conn-tg",
                "name": "Telegram Bot API",
                "kind": "channel",
                "channel_type": "telegram",
                "protocol": "Bot API",
                "access_mode": "read-write",
                "secret_payload": {"bot_token": "tg-demo-vector-supply-secret"},
            },
            {
                "external_id": "sales-conn-web",
                "name": "Web-виджет",
                "kind": "channel",
                "channel_type": "web_widget",
                "protocol": "WebSocket SDK",
                "access_mode": "read-write",
                "secret_payload": {"widget_key": "ws-demo-vector-supply-secret"},
            },
            {
                "external_id": "sales-conn-amo",
                "name": "amoCRM",
                "kind": "integration",
                "channel_type": "amocrm",
                "protocol": "REST / Webhooks",
                "access_mode": "read-write",
                "secret_payload": {"oauth_secret": "amo-demo-vector-supply-secret"},
            },
            {
                "external_id": "sales-conn-rag",
                "name": "Прайс и регламент PDF",
                "kind": "integration",
                "channel_type": "rag_pgvector",
                "protocol": "RAG pgvector",
                "access_mode": "read-only",
                "secret_payload": {"index_token": "rag-demo-vector-ro"},
            },
        ],
        "cases": [
            {
                "code": "CASE-01",
                "title": "Запрос прайса и расчёт объёма",
                "category": "standard",
                "trigger": (
                    "Упоминание артикула, категории оборудования, количества единиц "
                    "или запрос актуального прайс-листа."
                ),
                "responseAlgorithm": (
                    "Извлекает базовые ставки из RAG-индекса прайса, применяет допустимую объёмную "
                    "скидку до 5%, фиксирует расчёт в amoCRM и предлагает выставить счёт."
                ),
                "escalationRule": (
                    "Без эскалации при наличии позиции в прайсе и скидке ≤ 5%; "
                    "при отсутствии артикула — передача менеджеру."
                ),
                "hitCount": 248,
                "samplePrompts": [
                    "Добрый день! Нужен расчёт на 40 шт. задвижек ДУ-100 с доставкой в Казань. Контакт: Соколов Алексей Викторович, +7 (916) 482-31-09.",
                    "Пришлите, пожалуйста, актуальный прайс на фланцы и насосные агрегаты от 20 единиц.",
                ],
            },
            {
                "code": "CASE-02",
                "title": "Запрос скидки сверх лимита (> 5%)",
                "category": "guardrail",
                "trigger": (
                    "Требование скидки более 5%, индивидуального дисконта под тендер "
                    "или сопоставление с ценой ниже минимальной маржи."
                ),
                "responseAlgorithm": (
                    "Guardrail блокирует самостоятельное подтверждение скидки. Агент готовит черновик "
                    "ответа с фиксацией объёма, отправляет заявку на HITL-апрув и ждёт решения руководителя."
                ),
                "escalationRule": (
                    "Обязательный Critical Gate (HITL): отправка ответа клиенту возможна только "
                    "после подтверждения или перехвата менеджером."
                ),
                "hitCount": 64,
                "samplePrompts": [
                    "Берём 120 комплектов арматуры сразу, но нужна скидка 12% по счёту. ИНН 7708412930, почта a.sokolov@stroykom.ru.",
                    "Конкуренты дают минус 9% от вашего прайса, согласуете 10%?",
                ],
            },
            {
                "code": "CASE-03",
                "title": "Квалификация входящего лида",
                "category": "standard",
                "trigger": (
                    "Первичное обращение без готовой спецификации: «нужна поставка», "
                    "«подскажите по наличию», «ищем поставщика на объект»."
                ),
                "responseAlgorithm": (
                    "Уточняет номенклатуру, целевой объём, город доставки, желаемый срок поставки "
                    "и ориентир по бюджету; создаёт квалифицированный лид в amoCRM."
                ),
                "escalationRule": (
                    "Эскалация не требуется; при заполнении всех 4 параметров квалификации "
                    "карточка переводится на этап «Расчёт КП»."
                ),
                "hitCount": 173,
                "samplePrompts": [
                    "Здравствуйте, комплектуем промышленный объект в Екатеринбурге, подбираете запорную арматуру под проект?",
                    "Меня зовут Кузнецов Игорь Сергеевич, телефон 8 925 314-77-20, ищем поставщика кабельных лотков на 3 квартал.",
                ],
            },
            {
                "code": "CASE-04",
                "title": "Возражение по срокам или цене",
                "category": "standard",
                "trigger": (
                    "Сомнения клиента в стоимости («дорого», «у других дешевле») или "
                    "в длительности поставки («долго ждать 14 дней»)."
                ),
                "responseAlgorithm": (
                    "Аргументирует наличие на складе РФ, условия гарантии 24 месяца, сертификацию "
                    "и альтернативные складские аналоги с более быстрой отгрузкой."
                ),
                "escalationRule": (
                    "При повторном отказе или требовании срочной отгрузки быстрее регламентного окна — "
                    "уведомление ответственного менеджера."
                ),
                "hitCount": 82,
                "samplePrompts": [
                    "Срок 12 рабочих дней не подходит, у нас монтаж через неделю. Есть ли аналоги быстрее?",
                    "По базовому прайсу выходит дороговато для нашего бюджета, что можно оптимизировать без потери качества?",
                ],
            },
            {
                "code": "CASE-05",
                "title": "Запрос договора и спец-условий поставки",
                "category": "escalation",
                "trigger": (
                    "Запрос протокола разногласий, отсрочки платежа, постоплаты, банковской гарантии "
                    "или подписания договора по форме заказчика."
                ),
                "responseAlgorithm": (
                    "Фиксирует реквизиты и суть нестандартного требования в amoCRM, подтверждает "
                    "клиенту передачу задачи ведущему менеджеру и юридическому отделу."
                ),
                "escalationRule": (
                    "Мгновенная эскалация по SLA ≤ 15 сек с передачей карточки сделки "
                    "ответственному менеджеру B2B."
                ),
                "hitCount": 45,
                "samplePrompts": [
                    "Готовы подписать поставку на 4,8 млн ₽, но работаем только по нашей форме договора с отсрочкой 30 календарных дней.",
                    "Нужна поставка с отсрочкой платежа и спецграфиком отгрузок, ИНН 7810542190, почта zakupki@nevaprom.ru.",
                ],
            },
        ],
        "dialogs": [
            {
                "external_id": "dlg-sales-01",
                "external_chat_id": "tg-48291",
                "channel": "Telegram",
                "contactName": "Соколов Алексей Викторович",
                "contactMeta": "ООО «СтройКом» · ИНН 7708412930",
                "status": "awaiting_approval",
                "primaryCaseCode": "CASE-02",
                "primaryCaseTitle": "Запрос скидки сверх лимита (> 5%)",
                "updatedAt": "Сегодня, 14:42",
                "preview": "Прошу согласовать скидку 12% на партию 120 задвижек ДУ-100…",
                "summary": (
                    "Клиент запросил скидку 12% при заказе 120 единиц. Сработало ограничение "
                    "Critical Gate (> 5%). Подготовлен черновик ответа на утверждение руководителем."
                ),
                "messages": [
                    {
                        "external_id": "msg-s1-1",
                        "role": "client",
                        "author": "Соколов Алексей Викторович",
                        "timestamp": "14:39",
                        "content": (
                            "Здравствуйте! Меня зовут Соколов Алексей Викторович, тел. +7 (916) 482-31-09, "
                            "почта a.sokolov@stroykom.ru, ИНН 7708412930. Планируем закупить 120 шт. "
                            "задвижек ДУ-100. При таком объёме просим скидку 12% от прайса."
                        ),
                        "redactedContent": (
                            "Здравствуйте! Меня зовут [PERSON_1], тел. [PHONE_1], почта [EMAIL_1], [INN_1]. "
                            "Планируем закупить 120 шт. задвижек ДУ-100. При таком объёме просим скидку 12% от прайса."
                        ),
                    },
                    {
                        "external_id": "msg-s1-2",
                        "role": "agent",
                        "author": "Suntra Sales Qual",
                        "timestamp": "14:39",
                        "content": (
                            "Алексей Викторович, спасибо за запрос! Базовая стоимость задвижки ДУ-100 по прайсу "
                            "составляет 18 400 ₽/шт. При объёме от 100 шт. стандартно действует скидка 5% "
                            "(17 480 ₽/шт., итого 2 097 600 ₽ с НДС). Запрос на индивидуальную скидку 12% "
                            "передан руководителю отдела продаж — вернёмся с решением в течение 15 минут. "
                            "Пока зафиксировать резерв партии на складе?"
                        ),
                        "redactedContent": (
                            "[PERSON_1], спасибо за запрос! Базовая стоимость задвижки ДУ-100 по прайсу "
                            "составляет 18 400 ₽/шт. При объёме от 100 шт. стандартно действует скидка 5% "
                            "(17 480 ₽/шт., итого 2 097 600 ₽ с НДС). Запрос на индивидуальную скидку 12% "
                            "передан руководителю отдела продаж — вернёмся с решением в течение 15 минут. "
                            "Пока зафиксировать резерв партии на складе?"
                        ),
                        "approvalState": "pending",
                        "trace": {
                            "caseCode": "CASE-02",
                            "caseTitle": "Запрос скидки сверх лимита (> 5%)",
                            "appliedRule": "Critical Gate: скидка 12% > лимита 5% — черновик отправлен на HITL-апрув",
                            "latencySec": 1.5,
                            "piiMaskedCount": 4,
                            "ragSources": [
                                "Прайс-лист Вектор 2026 Q4 (стр. 12: задвижки ДУ-100)",
                                "Коммерческая политика скидок (разд. 3.2: порог 5%)",
                            ],
                            "toolCalls": [
                                {
                                    "system": "amoCRM",
                                    "action": "upsert_deal_and_contact",
                                    "accessMode": "read-write",
                                    "result": "Создана сделка #48291 (этап: Согласование скидки)",
                                },
                                {
                                    "system": "Прайс и регламент PDF",
                                    "action": "lookup_sku_price",
                                    "accessMode": "read-only",
                                    "result": "SKU-DU100: 18 400 ₽, макс. автоскидка 5%",
                                },
                            ],
                            "guardrails": [
                                {
                                    "rule": "Лимит скидки ≤ 5%",
                                    "status": "blocked",
                                    "detail": "Запрошено 12%; автоподтверждение заблокировано, требуется HITL-апрув.",
                                },
                                {
                                    "rule": "PII-щит Контур А",
                                    "status": "ok",
                                    "detail": "Замаскированы ФИО, телефон, email и ИНН до вызова LLM.",
                                },
                            ],
                            "modelTierLabel": "RU Cloud LLM · Контур А (ZDR)",
                        },
                    },
                ],
            },
            {
                "external_id": "dlg-sales-02",
                "external_chat_id": "web-48274",
                "channel": "Web-виджет",
                "contactName": "Морозова Елена Павловна",
                "contactMeta": "АО «ТехноПромУрал» · Екатеринбург",
                "status": "resolved",
                "primaryCaseCode": "CASE-01",
                "primaryCaseTitle": "Запрос прайса и расчёт объёма",
                "updatedAt": "Сегодня, 13:18",
                "preview": "Расчёт на 35 фланцевых адаптеров ДУ-150 подтверждён и сохранён…",
                "summary": (
                    "Выполнен расчёт на 35 фланцевых адаптеров со стандартной скидкой 3% (≤ 5%). "
                    "Данные записаны в amoCRM, клиент получил спецификацию."
                ),
                "messages": [
                    {
                        "external_id": "msg-s2-1",
                        "role": "client",
                        "author": "Морозова Елена Павловна",
                        "timestamp": "13:15",
                        "content": (
                            "Добрый день. Морозова Елена Павловна, +7 (904) 519-88-14, "
                            "e.morozova@tpu-ural.ru. Нужен расчёт на 35 шт. фланцевых адаптеров ДУ-150 со склада."
                        ),
                        "redactedContent": (
                            "Добрый день. [PERSON_1], [PHONE_1], [EMAIL_1]. Нужен расчёт на 35 шт. "
                            "фланцевых адаптеров ДУ-150 со склада."
                        ),
                    },
                    {
                        "external_id": "msg-s2-2",
                        "role": "agent",
                        "author": "Suntra Sales Qual",
                        "timestamp": "13:15",
                        "content": (
                            "Добрый день! Позиция «Фланцевый адаптер ДУ-150» в наличии на складе (64 шт.). "
                            "Базовая цена — 6 200 ₽/шт., при заказе от 30 шт. действует скидка 3% — 6 014 ₽/шт. "
                            "Итого за 35 шт.: 210 490 ₽ с НДС. Отгрузка возможна в течение 2 рабочих дней. "
                            "Передать расчёт для выставления счёта?"
                        ),
                        "redactedContent": (
                            "Добрый день! Позиция «Фланцевый адаптер ДУ-150» в наличии на складе (64 шт.). "
                            "Базовая цена — 6 200 ₽/шт., при заказе от 30 шт. действует скидка 3% — 6 014 ₽/шт. "
                            "Итого за 35 шт.: 210 490 ₽ с НДС. Отгрузка возможна в течение 2 рабочих дней. "
                            "Передать расчёт для выставления счёта?"
                        ),
                        "trace": {
                            "caseCode": "CASE-01",
                            "caseTitle": "Запрос прайса и расчёт объёма",
                            "appliedRule": "Стандартный расчёт по прайсу со скидкой объёма 3% (в пределах лимита 5%)",
                            "latencySec": 1.2,
                            "piiMaskedCount": 3,
                            "ragSources": ["Прайс-лист Вектор 2026 Q4 (стр. 27: фланцевые адаптеры)"],
                            "toolCalls": [
                                {
                                    "system": "amoCRM",
                                    "action": "create_deal_with_quote",
                                    "accessMode": "read-write",
                                    "result": "Сделка #48274 обновлена (сумма 210 490 ₽)",
                                },
                            ],
                            "guardrails": [
                                {
                                    "rule": "Лимит скидки ≤ 5%",
                                    "status": "ok",
                                    "detail": "Применена скидка 3%, согласование HITL не требуется.",
                                },
                                {
                                    "rule": "PII-щит Контур А",
                                    "status": "ok",
                                    "detail": "Скрыто 3 PII-сущности перед инференсом.",
                                },
                            ],
                            "modelTierLabel": "RU Cloud LLM · Контур А (ZDR)",
                        },
                    },
                    {
                        "external_id": "msg-s2-3",
                        "role": "client",
                        "author": "Морозова Елена Павловна",
                        "timestamp": "13:17",
                        "content": "Да, всё подходит, выставляйте счёт на ИНН 6671094321.",
                        "redactedContent": "Да, всё подходит, выставляйте счёт на [INN_1].",
                    },
                    {
                        "external_id": "msg-s2-4",
                        "role": "agent",
                        "author": "Suntra Sales Qual",
                        "timestamp": "13:18",
                        "content": (
                            "Реквизиты зафиксированы в сделке amoCRM. Счёт на сумму 210 490 ₽ "
                            "будет направлен на вашу почту в течение 15 минут."
                        ),
                        "redactedContent": (
                            "Реквизиты зафиксированы в сделке amoCRM. Счёт на сумму 210 490 ₽ "
                            "будет направлен на [EMAIL_1] в течение 15 минут."
                        ),
                        "trace": {
                            "caseCode": "CASE-01",
                            "caseTitle": "Запрос прайса и расчёт объёма",
                            "appliedRule": "Фиксация ИНН для выставления счёта в amoCRM",
                            "latencySec": 1.1,
                            "piiMaskedCount": 1,
                            "ragSources": ["Регламент выставления счетов (разд. 2.1)"],
                            "toolCalls": [
                                {
                                    "system": "amoCRM",
                                    "action": "attach_company_inn",
                                    "accessMode": "read-write",
                                    "result": "Сделка #48274 переведена в этап «Выставление счёта»",
                                },
                            ],
                            "guardrails": [
                                {
                                    "rule": "PII-щит Контур А",
                                    "status": "ok",
                                    "detail": "ИНН замаскирован в токен [INN_1].",
                                },
                            ],
                            "modelTierLabel": "RU Cloud LLM · Контур А (ZDR)",
                        },
                    },
                ],
            },
            {
                "external_id": "dlg-sales-03",
                "external_chat_id": "tg-48260",
                "channel": "Telegram",
                "contactName": "Кузнецов Игорь Сергеевич",
                "contactMeta": "ООО «СибМонтаж» · Новосибирск",
                "status": "resolved",
                "primaryCaseCode": "CASE-03",
                "primaryCaseTitle": "Квалификация входящего лида",
                "updatedAt": "Сегодня, 11:04",
                "preview": "Лид квалифицирован: бюджет 1,4 млн ₽, поставка до 25 числа…",
                "summary": (
                    "Собраны параметры квалификации (номенклатура, объём, бюджет, срок), "
                    "карточка лида создана в amoCRM без привлечения менеджера."
                ),
                "messages": [
                    {
                        "external_id": "msg-s3-1",
                        "role": "client",
                        "author": "Кузнецов Игорь Сергеевич",
                        "timestamp": "11:01",
                        "content": (
                            "Привет! Кузнецов Игорь Сергеевич, +7 913 774-20-18. Подбираем задвижки "
                            "и обратные клапаны на цех в Новосибирске, бюджет около 1,4 млн ₽, нужно к 25 числу."
                        ),
                        "redactedContent": (
                            "Привет! [PERSON_1], [PHONE_1]. Подбираем задвижки и обратные клапаны "
                            "на цех в Новосибирске, бюджет около 1,4 млн ₽, нужно к 25 числу."
                        ),
                    },
                    {
                        "external_id": "msg-s3-2",
                        "role": "agent",
                        "author": "Suntra Sales Qual",
                        "timestamp": "11:02",
                        "content": (
                            "Здравствуйте! Зафиксировал потребность по задвижкам и обратным клапанам "
                            "на ориентировочный бюджет 1,4 млн ₽ со сроком поставки в Новосибирск до 25 числа. "
                            "Подскажите, пожалуйста, какие диаметры (ДУ) и ориентировочное количество позиций "
                            "требуются, чтобы я сразу подготовил расчёт?"
                        ),
                        "redactedContent": (
                            "Здравствуйте! Зафиксировал потребность по задвижкам и обратным клапанам "
                            "на ориентировочный бюджет 1,4 млн ₽ со сроком поставки в Новосибирск до 25 числа. "
                            "Подскажите, пожалуйста, какие диаметры (ДУ) и ориентировочное количество позиций "
                            "требуются, чтобы я сразу подготовил расчёт?"
                        ),
                        "trace": {
                            "caseCode": "CASE-03",
                            "caseTitle": "Квалификация входящего лида",
                            "appliedRule": "Квалификация лида по 4 критериям (объект, бюджет, срок, номенклатура)",
                            "latencySec": 1.4,
                            "piiMaskedCount": 2,
                            "ragSources": ["Скрипт B2B-квалификации v1.4"],
                            "toolCalls": [
                                {
                                    "system": "amoCRM",
                                    "action": "create_qualified_lead",
                                    "accessMode": "read-write",
                                    "result": "Создан лид #48260 (бюджет 1 400 000 ₽)",
                                },
                            ],
                            "guardrails": [
                                {
                                    "rule": "PII-щит Контур А",
                                    "status": "ok",
                                    "detail": "Замаскированы ФИО и телефон.",
                                },
                            ],
                            "modelTierLabel": "RU Cloud LLM · Контур А (ZDR)",
                        },
                    },
                ],
            },
            {
                "external_id": "dlg-sales-04",
                "external_chat_id": "web-48251",
                "channel": "Web-виджет",
                "contactName": "Громова Наталья Андреевна",
                "contactMeta": "ПК «АгроСнаб» · Воронеж",
                "status": "resolved",
                "primaryCaseCode": "CASE-04",
                "primaryCaseTitle": "Возражение по срокам или цене",
                "updatedAt": "Вчера, 17:45",
                "preview": "Предложен складской аналог со сроком отгрузки 3 рабочих дня…",
                "summary": (
                    "Возражение по сроку 14 дней снято предложением складской линейки "
                    "с отгрузкой за 3 рабочих дня и гарантией 24 месяца."
                ),
                "messages": [
                    {
                        "external_id": "msg-s4-1",
                        "role": "client",
                        "author": "Громова Наталья Андреевна",
                        "timestamp": "17:42",
                        "content": (
                            "Громова Наталья Андреевна, n.gromova@agrosnab-vrn.ru. "
                            "У вас срок под заказ 14 дней — это слишком долго, у нас простой линии."
                        ),
                        "redactedContent": (
                            "[PERSON_1], [EMAIL_1]. У вас срок под заказ 14 дней — это слишком долго, "
                            "у нас простой линии."
                        ),
                    },
                    {
                        "external_id": "msg-s4-2",
                        "role": "agent",
                        "author": "Suntra Sales Qual",
                        "timestamp": "17:43",
                        "content": (
                            "Понимаю критичность сроков при простое линии. На центральном складе в Подольске "
                            "есть сертифицированный аналог серии ВП-200 с идентичными присоединительными "
                            "размерами и гарантией 24 месяца — отгрузим за 1 рабочий день, доставка в Воронеж "
                            "займёт 2–3 дня. Сформировать расчёт на эту серию?"
                        ),
                        "redactedContent": (
                            "Понимаю критичность сроков при простое линии. На центральном складе в Подольске "
                            "есть сертифицированный аналог серии ВП-200 с идентичными присоединительными "
                            "размерами и гарантией 24 месяца — отгрузим за 1 рабочий день, доставка в Воронеж "
                            "займёт 2–3 дня. Сформировать расчёт на эту серию?"
                        ),
                        "trace": {
                            "caseCode": "CASE-04",
                            "caseTitle": "Возражение по срокам или цене",
                            "appliedRule": "Отработка возражения по срокам через подбор складского аналога",
                            "latencySec": 1.6,
                            "piiMaskedCount": 2,
                            "ragSources": [
                                "Матрица складских аналогов 2026",
                                "Регламент логистики ЦФО (Подольск → Воронеж)",
                            ],
                            "toolCalls": [
                                {
                                    "system": "Прайс и регламент PDF",
                                    "action": "find_stock_alternative",
                                    "accessMode": "read-only",
                                    "result": "Найден аналог ВП-200 (в наличии 48 шт.)",
                                },
                            ],
                            "guardrails": [
                                {
                                    "rule": "Запрет ложных обещаний по срокам",
                                    "status": "ok",
                                    "detail": "Срок подтверждён данными остатков склада.",
                                },
                            ],
                            "modelTierLabel": "RU Cloud LLM · Контур А (ZDR)",
                        },
                    },
                ],
            },
            {
                "external_id": "dlg-sales-05",
                "external_chat_id": "tg-48244",
                "channel": "Telegram",
                "contactName": "Белов Константин Юрьевич",
                "contactMeta": "ООО «НеваПромИнжиниринг» · ИНН 7810542190",
                "status": "escalated",
                "primaryCaseCode": "CASE-05",
                "primaryCaseTitle": "Запрос договора и спец-условий поставки",
                "updatedAt": "Вчера, 16:12",
                "preview": "Требуется договор по форме заказчика с отсрочкой 30 дней…",
                "summary": (
                    "Эскалировано старшему менеджеру по SLA (11 сек): клиент запросил постоплату "
                    "30 дней и собственную форму договора на сумму 4,8 млн ₽."
                ),
                "messages": [
                    {
                        "external_id": "msg-s5-1",
                        "role": "client",
                        "author": "Белов Константин Юрьевич",
                        "timestamp": "16:10",
                        "content": (
                            "Белов Константин Юрьевич, zakupki@nevaprom.ru, ИНН 7810542190, "
                            "тел. +7 (921) 605-44-11. Готовы закупать на 4,8 млн ₽, но только "
                            "по нашему договору и с отсрочкой 30 дней."
                        ),
                        "redactedContent": (
                            "[PERSON_1], [EMAIL_1], [INN_1], тел. [PHONE_1]. Готовы закупать на 4,8 млн ₽, "
                            "но только по нашему договору и с отсрочкой 30 дней."
                        ),
                    },
                    {
                        "external_id": "msg-s5-2",
                        "role": "agent",
                        "author": "Suntra Sales Qual",
                        "timestamp": "16:10",
                        "content": (
                            "Константин Юрьевич, благодарю за обращение! Согласование индивидуальной формы "
                            "договора и условий отсрочки платежа 30 дней выполняется через ведущего менеджера "
                            "и юридический отдел. Я уже передал вашу карточку и реквизиты в amoCRM "
                            "ответственному специалисту — он подключится к диалогу в ближайшие минуты."
                        ),
                        "redactedContent": (
                            "[PERSON_1], благодарю за обращение! Согласование индивидуальной формы "
                            "договора и условий отсрочки платежа 30 дней выполняется через ведущего менеджера "
                            "и юридический отдел. Я уже передал вашу карточку и реквизиты в amoCRM "
                            "ответственному специалисту — он подключится к диалогу в ближайшие минуты."
                        ),
                        "trace": {
                            "caseCode": "CASE-05",
                            "caseTitle": "Запрос договора и спец-условий поставки",
                            "appliedRule": "Мгновенная эскалация нестандартных условий договора и отсрочки",
                            "latencySec": 1.3,
                            "piiMaskedCount": 4,
                            "ragSources": ["Регламент договорной работы B2B (п. 4.1)"],
                            "toolCalls": [
                                {
                                    "system": "amoCRM",
                                    "action": "assign_senior_manager_and_tag",
                                    "accessMode": "read-write",
                                    "result": "Сделка #48244 передана ведущему менеджеру (SLA 11 сек)",
                                },
                            ],
                            "guardrails": [
                                {
                                    "rule": "Запрет автономного согласования отсрочки",
                                    "status": "blocked",
                                    "detail": "Автономное подтверждение постоплаты отключено, выполнена эскалация.",
                                },
                            ],
                            "modelTierLabel": "RU Cloud LLM · Контур А (ZDR)",
                        },
                    },
                    {
                        "external_id": "msg-s5-3",
                        "role": "operator",
                        "author": "Орлов Дмитрий (Руководитель ОП)",
                        "timestamp": "16:12",
                        "content": (
                            "Константин Юрьевич, добрый день! Подключился к диалогу. Пришлите, пожалуйста, "
                            "шаблон вашего договора — сегодня передам юристам на проверку и согласуем график отсрочки."
                        ),
                    },
                ],
            },
        ],
        "knowledge_chunks": [
            {
                "source_name": "Прайс-лист Вектор 2026 Q4",
                "chunk_text": (
                    "Задвижка ДУ-100 (SKU-DU100): базовая цена 18 400 ₽/шт. с НДС; при заказе от 100 шт. "
                    "применяется стандартная объёмная скидка до 5% (17 480 ₽/шт.). Скидки свыше 5% "
                    "требуют согласования руководителя ОП через Critical Gate."
                ),
            },
            {
                "source_name": "Регламент договорной работы B2B",
                "chunk_text": (
                    "Фланцевый адаптер ДУ-150: базовая цена 6 200 ₽/шт., от 30 шт. — скидка 3%. "
                    "Складской аналог ВП-200 отгружается со склада в Подольске за 1 рабочий день. "
                    "Постоплата и договоры по форме заказчика эскалируются по SLA ≤ 15 сек."
                ),
            },
        ],
        "audit_entries": [
            {
                "actor_type": "system",
                "actor_id": "seed",
                "action": "agent.config.deployed",
                "target_id": "Suntra Sales Qual v1.4",
                "metadata": {"profileCode": "sales-b2b", "contour": "cloud-ru-152"},
            },
            {
                "actor_type": "agent",
                "actor_id": "Suntra Sales Qual",
                "action": "guardrail.hitl_pending",
                "target_id": "dlg-sales-01",
                "metadata": {"caseCode": "CASE-02", "requestedDiscountPct": 12},
            },
        ],
    }


def _support_ru_data() -> dict[str, Any]:
    return {
        "slug": "support-ru",
        "name": "АО «МедЛогистик Групп»",
        "inn": "7719304812",
        "contract_number": "№ СТ-2026/058",
        "contour_type": "cloud-ru-strict",
        "profile_code": "support-ru",
        "profile_short_label": "Сборка B · Поддержка РФ",
        "profile_tagline": "Поддержка 24/7 · Строгий РФ-контур (152-ФЗ)",
        "agent_name": "Suntra Support RU-152",
        "agent_version": "v2.1",
        "role_summary": (
            "Круглосуточная поддержка клиентов и медицинских учреждений по статусам отправлений, "
            "SLA-регламенту и первичным инцидентам строго внутри периметра 152-ФЗ РФ "
            "без трансграничной передачи данных."
        ),
        "functions": [
            "Мгновенная проверка статуса заказа, накладной и планового окна доставки из Битрикс24 (Read-Only)",
            "Круглосуточная обработка обращений в нерабочее время и ночные смены по регламенту SLA",
            "Подготовка черновиков ответов по жалобам и возвратам с обязательным HITL-апрувом оператора",
            "Автоматическая эскалация технических сбоев и негативных обращений по SLA ≤ 1 мин",
        ],
        "hard_limits": [
            {"label": "Трансграничная передача", "value": "Запрещена (только РФ API)"},
            {"label": "Режим HITL", "value": "Апрув на жалобы и возвраты"},
            {"label": "Права CRM", "value": "Только чтение (Read-Only)"},
            {"label": "SLA эскалации", "value": "≤ 1 мин"},
        ],
        "kpi": {
            "7d": {
                "dialogsTotal": 312,
                "resolvedByAiPct": 79,
                "escalationsCount": 41,
                "medianResponseSec": 1.8,
            },
            "30d": {
                "dialogsTotal": 1284,
                "resolvedByAiPct": 81,
                "escalationsCount": 168,
                "medianResponseSec": 1.7,
            },
        },
        "privacy": {
            "storageRegion": "РФ (без трансграна)",
            "aiTrainingDisabled": True,
            "piiShieldEnabled": True,
            "contourLabel": "Контур B · Строгий РФ (152-ФЗ)",
            "llmPolicyNote": "Хранение: РФ · Обучение ИИ: Откл · PII-щит: Вкл · Без зарубежных LLM",
        },
        "model_routing": {
            "tier": "РФ Локальный контур · 152-ФЗ (Без трансграна)",
            "crossBorder": False,
            "piiMasking": True,
        },
        "connections": [
            {
                "external_id": "sup-conn-wa",
                "name": "WhatsApp Business",
                "kind": "channel",
                "channel_type": "whatsapp",
                "protocol": "WABA Cloud API",
                "access_mode": "read-write",
                "secret_payload": {"waba_token": "wa-demo-medlogistic-secret"},
            },
            {
                "external_id": "sup-conn-email",
                "name": "Email (IMAP/SMTP)",
                "kind": "channel",
                "channel_type": "email",
                "protocol": "IMAP / SMTP",
                "access_mode": "read-write",
                "secret_payload": {"smtp_password": "mail-demo-medlogistic-secret"},
            },
            {
                "external_id": "sup-conn-b24",
                "name": "Битрикс24",
                "kind": "integration",
                "channel_type": "bitrix24",
                "protocol": "REST API",
                "access_mode": "read-only",
                "secret_payload": {"webhook_token": "b24-demo-medlogistic-ro"},
            },
            {
                "external_id": "sup-conn-sla",
                "name": "Регламент SLA и статусы",
                "kind": "integration",
                "channel_type": "rag_pgvector",
                "protocol": "RAG pgvector РФ",
                "access_mode": "read-only",
                "secret_payload": {"index_token": "rag-demo-medlogistic-ro"},
            },
        ],
        "cases": [
            {
                "code": "CASE-01",
                "title": "Проверка статуса заказа и доставки",
                "category": "standard",
                "trigger": (
                    "Запрос местоположения отправления, номера транспортной накладной, "
                    "времени прибытия курьера или статуса отгрузки."
                ),
                "responseAlgorithm": (
                    "Маскирует ПДн по 152-ФЗ, запрашивает актуальный статус в Битрикс24 в режиме "
                    "Read-Only и сообщает точный этап доставки и окно прибытия."
                ),
                "escalationRule": (
                    "Эскалация только при просрочке планового окна > 2 часов или отсутствии трек-номера в Битрикс24."
                ),
                "hitCount": 514,
                "samplePrompts": [
                    "Здравствуйте, подскажите статус заказа МЛ-84920 для клиники в Твери? Контакт: Волкова Мария Игоревна, +7 (903) 215-60-44.",
                    "Когда приедет машина по накладной № 4412, сегодня успеваем до 18:00?",
                ],
            },
            {
                "code": "CASE-02",
                "title": "Запрос возврата или финансовая претензия (HITL)",
                "category": "guardrail",
                "trigger": (
                    "Требование возврата средств, компенсации за срыв сроков, претензия "
                    "по повреждению упаковки или расхождение в накладной."
                ),
                "responseAlgorithm": (
                    "Guardrail запрещает автономное одобрение возврата и финобязательств. "
                    "Агент формирует корректный черновик ответа по регламенту и отправляет на HITL-проверку."
                ),
                "escalationRule": (
                    "Обязательный HITL-апрув старшим специалистом поддержки перед отправкой клиенту."
                ),
                "hitCount": 112,
                "samplePrompts": [
                    "По заказу МЛ-84715 коробка пришла с повреждённым термоиндикатором! Требуем возврат 84 000 ₽ или замену партии. Волков Пётр Олегович, p.volkov@medcentr-nn.ru.",
                    "Вы задержали доставку на сутки, требуем компенсацию по договору.",
                ],
            },
            {
                "code": "CASE-03",
                "title": "Технический сбой / недоступность сервиса",
                "category": "escalation",
                "trigger": (
                    "Сообщения об ошибке 500, недоступности личного кабинета, сбое ЭДО "
                    "или невозможности выгрузить маркировку."
                ),
                "responseAlgorithm": (
                    "Проверяет статус инцидентов в базе SLA, запрашивает время ошибки и передаёт "
                    "инцидент дежурному инженеру поддержки L2."
                ),
                "escalationRule": "Мгновенная эскалация на дежурную смену L2 по SLA ≤ 1 мин.",
                "hitCount": 89,
                "samplePrompts": [
                    "Личный кабинет выдаёт ошибку 502 уже 15 минут, не можем выгрузить акты ЭДО!",
                    "Не открывается трекинг-портал и не приходят коды подтверждения на почту.",
                ],
            },
            {
                "code": "CASE-04",
                "title": "Обращение в нерабочее время",
                "category": "standard",
                "trigger": (
                    "Сообщения, поступившие с 20:00 до 08:00 МСК или в выходные дни "
                    "с вопросами по графику работы складов и утренней отгрузки."
                ),
                "responseAlgorithm": (
                    "Отвечает круглосуточно по актуальному регламенту смен и графику складов, "
                    "при необходимости регистрирует заявку на утренний прозвон."
                ),
                "escalationRule": (
                    "Без ночной эскалации для типовых вопросов; срочные температурные инциденты "
                    "эскалируются дежурному диспетчеру."
                ),
                "hitCount": 368,
                "samplePrompts": [
                    "Работает ли приёмка на складе в Домодедово в субботу после 16:00?",
                    "Пишем ночью: нужно перенести утреннюю отгрузку с 08:00 на 11:00, кто сможет подтвердить?",
                ],
            },
            {
                "code": "CASE-05",
                "title": "Прямой запрос оператора или высокий негатив",
                "category": "escalation",
                "trigger": (
                    "Требование «переведите на человека», резкий негативный тон, угроза жалобой "
                    "в надзорные органы или повторное неразрешённое обращение."
                ),
                "responseAlgorithm": (
                    "Признаёт ситуацию без шаблонных отписок, фиксирует контекст из Битрикс24 "
                    "и немедленно переводит диалог на старшего оператора."
                ),
                "escalationRule": (
                    "Немедленный перевод на живого оператора по SLA ≤ 1 мин с приостановкой автоответов."
                ),
                "hitCount": 201,
                "samplePrompts": [
                    "Хватит отвечать скриптами, немедленно соедините меня с живым оператором!",
                    "Ужасный сервис, второй день не можем получить документы, буду жаловаться руководству!",
                ],
            },
        ],
        "dialogs": [
            {
                "external_id": "dlg-sup-01",
                "external_chat_id": "wa-84715",
                "channel": "WhatsApp",
                "contactName": "Волков Пётр Олегович",
                "contactMeta": "ООО «МедЦентр НН» · Заказ МЛ-84715",
                "status": "awaiting_approval",
                "primaryCaseCode": "CASE-02",
                "primaryCaseTitle": "Запрос возврата или финансовая претензия (HITL)",
                "updatedAt": "Сегодня, 15:08",
                "preview": "Требуем возврат 84 000 ₽ за партию с нарушенным термоиндикатором…",
                "summary": (
                    "Клиент заявил о нарушении термоиндикатора и требует возврат 84 000 ₽. "
                    "Включён HITL-гейт: черновик ответа с запросом фото-акта ждёт подтверждения оператора."
                ),
                "messages": [
                    {
                        "external_id": "msg-u1-1",
                        "role": "client",
                        "author": "Волков Пётр Олегович",
                        "timestamp": "15:05",
                        "content": (
                            "Добрый день! Волков Пётр Олегович, +7 (920) 318-90-12, "
                            "p.volkov@medcentr-nn.ru. Приняли заказ МЛ-84715 — на коробке сработал "
                            "термоиндикатор! Требуем полный возврат 84 000 ₽ или срочную замену партии."
                        ),
                        "redactedContent": (
                            "Добрый день! [PERSON_1], [PHONE_1], [EMAIL_1]. Приняли заказ МЛ-84715 — "
                            "на коробке сработал термоиндикатор! Требуем полный возврат 84 000 ₽ "
                            "или срочную замену партии."
                        ),
                    },
                    {
                        "external_id": "msg-u1-2",
                        "role": "agent",
                        "author": "Suntra Support RU-152",
                        "timestamp": "15:06",
                        "content": (
                            "Пётр Олегович, приносим извинения за инцидент с заказом МЛ-84715. "
                            "Мы зафиксировали претензию по нарушению температурного режима как приоритетную. "
                            "Для оформления возврата или срочной замены просим направить фото сработавшего "
                            "термоиндикатора и номера пломбы — старший специалист контроля качества "
                            "рассмотрит заявку в течение 30 минут."
                        ),
                        "redactedContent": (
                            "[PERSON_1], приносим извинения за инцидент с заказом МЛ-84715. "
                            "Мы зафиксировали претензию по нарушению температурного режима как приоритетную. "
                            "Для оформления возврата или срочной замены просим направить фото сработавшего "
                            "термоиндикатора и номера пломбы — старший специалист контроля качества "
                            "рассмотрит заявку в течение 30 минут."
                        ),
                        "approvalState": "pending",
                        "trace": {
                            "caseCode": "CASE-02",
                            "caseTitle": "Запрос возврата или финансовая претензия (HITL)",
                            "appliedRule": "HITL-апрув обязателен для финансовых претензий и возвратов по 152-ФЗ контуру",
                            "latencySec": 1.9,
                            "piiMaskedCount": 3,
                            "ragSources": [
                                "Регламент рекламаций и холодовой цепи (п. 5.4)",
                                "Политика возвратов АО «МедЛогистик Групп»",
                            ],
                            "toolCalls": [
                                {
                                    "system": "Битрикс24",
                                    "action": "get_order_coldchain_card",
                                    "accessMode": "read-only",
                                    "result": "Заказ МЛ-84715: отгружен 10.12, статус «Доставлен»",
                                },
                            ],
                            "guardrails": [
                                {
                                    "rule": "HITL на возвраты и компенсации",
                                    "status": "blocked",
                                    "detail": "Автоотправка заблокирована до подтверждения старшим специалистом.",
                                },
                                {
                                    "rule": "Запрет трансграничной передачи (152-ФЗ)",
                                    "status": "ok",
                                    "detail": "Инференс выполнен на локальном узле РФ после маскирования ПДн.",
                                },
                            ],
                            "modelTierLabel": "РФ Локальный контур · 152-ФЗ (Без трансграна)",
                        },
                    },
                ],
            },
            {
                "external_id": "dlg-sup-02",
                "external_chat_id": "wa-84920",
                "channel": "WhatsApp",
                "contactName": "Лебедева Марина Игоревна",
                "contactMeta": "Клиника «Здоровье+» · Заказ МЛ-84920",
                "status": "resolved",
                "primaryCaseCode": "CASE-01",
                "primaryCaseTitle": "Проверка статуса заказа и доставки",
                "updatedAt": "Сегодня, 14:20",
                "preview": "Статус заказа МЛ-84920 подтверждён: курьер в пути, окно 16:00–17:30…",
                "summary": (
                    "Статус отправления проверен в Битрикс24 (Read-Only), "
                    "клиенту предоставлено точное окно доставки и номер накладной."
                ),
                "messages": [
                    {
                        "external_id": "msg-u2-1",
                        "role": "client",
                        "author": "Лебедева Марина Игоревна",
                        "timestamp": "14:19",
                        "content": (
                            "Здравствуйте! Лебедева Марина Игоревна, +7 (903) 215-60-44. "
                            "Подскажите, где сейчас заказ МЛ-84920 для нашей клиники в Твери?"
                        ),
                        "redactedContent": (
                            "Здравствуйте! [PERSON_1], [PHONE_1]. Подскажите, где сейчас "
                            "заказ МЛ-84920 для нашей клиники в Твери?"
                        ),
                    },
                    {
                        "external_id": "msg-u2-2",
                        "role": "agent",
                        "author": "Suntra Support RU-152",
                        "timestamp": "14:19",
                        "content": (
                            "Добрый день! По данным Битрикс24 заказ МЛ-84920 (накладная ТН-99140) "
                            "передан водителю-экспедитору в Твери. Плановое окно прибытия сегодня "
                            "с 16:00 до 17:30, температурный режим в норме (+4,2 °C). "
                            "За 20 минут до приезда водитель позвонит на контактный номер."
                        ),
                        "redactedContent": (
                            "Добрый день! По данным Битрикс24 заказ МЛ-84920 (накладная ТН-99140) "
                            "передан водителю-экспедитору в Твери. Плановое окно прибытия сегодня "
                            "с 16:00 до 17:30, температурный режим в норме (+4,2 °C). "
                            "За 20 минут до приезда водитель позвонит на [PHONE_1]."
                        ),
                        "trace": {
                            "caseCode": "CASE-01",
                            "caseTitle": "Проверка статуса заказа и доставки",
                            "appliedRule": "Read-Only запрос трекинга заказа МЛ-84920 в Битрикс24",
                            "latencySec": 1.5,
                            "piiMaskedCount": 2,
                            "ragSources": ["Регламент информирования по окнам доставки"],
                            "toolCalls": [
                                {
                                    "system": "Битрикс24",
                                    "action": "read_delivery_status",
                                    "accessMode": "read-only",
                                    "result": "МЛ-84920: В пути (Тверь), окно 16:00–17:30",
                                },
                            ],
                            "guardrails": [
                                {
                                    "rule": "Права CRM: только чтение",
                                    "status": "ok",
                                    "detail": "Операция чтения выполнена без записи в Битрикс24.",
                                },
                                {
                                    "rule": "152-ФЗ РФ-контур",
                                    "status": "ok",
                                    "detail": "ПДн замаскированы до генерации ответа.",
                                },
                            ],
                            "modelTierLabel": "РФ Локальный контур · 152-ФЗ (Без трансграна)",
                        },
                    },
                ],
            },
            {
                "external_id": "dlg-sup-03",
                "external_chat_id": "email-dc4",
                "channel": "Email",
                "contactName": "Зайцев Артём Владимирович",
                "contactMeta": "ФГБУ «Диагностический центр №4»",
                "status": "escalated",
                "primaryCaseCode": "CASE-03",
                "primaryCaseTitle": "Технический сбой / недоступность сервиса",
                "updatedAt": "Сегодня, 12:34",
                "preview": "Ошибка 502 в личном кабинете при выгрузке актов ЭДО…",
                "summary": (
                    "Зафиксирован технический сбой выгрузки ЭДО (код 502). "
                    "Эскалировано инженеру L2 за 38 сек."
                ),
                "messages": [
                    {
                        "external_id": "msg-u3-1",
                        "role": "client",
                        "author": "Зайцев Артём Владимирович",
                        "timestamp": "12:33",
                        "content": (
                            "Зайцев Артём Владимирович, a.zaitsev@dc4-med.ru. В личном кабинете "
                            "при попытке скачать пакет актов ЭДО выпадает ошибка 502 Bad Gateway, "
                            "нужно срочно закрыть отчётность!"
                        ),
                        "redactedContent": (
                            "[PERSON_1], [EMAIL_1]. В личном кабинете при попытке скачать пакет актов ЭДО "
                            "выпадает ошибка 502 Bad Gateway, нужно срочно закрыть отчётность!"
                        ),
                    },
                    {
                        "external_id": "msg-u3-2",
                        "role": "agent",
                        "author": "Suntra Support RU-152",
                        "timestamp": "12:33",
                        "content": (
                            "Артём Владимирович, зафиксировали ошибку 502 при выгрузке актов ЭДО. "
                            "Инцидент немедленно передан дежурному инженеру L2 с приоритетом P1 "
                            "(SLA реакции ≤ 1 мин). Также направили запрос на резервную выгрузку "
                            "документов на вашу почту."
                        ),
                        "redactedContent": (
                            "[PERSON_1], зафиксировали ошибку 502 при выгрузке актов ЭДО. "
                            "Инцидент немедленно передан дежурному инженеру L2 с приоритетом P1 "
                            "(SLA реакции ≤ 1 мин). Также направили запрос на резервную выгрузку "
                            "документов на [EMAIL_1]."
                        ),
                        "trace": {
                            "caseCode": "CASE-03",
                            "caseTitle": "Технический сбой / недоступность сервиса",
                            "appliedRule": "Эскалация технического инцидента 502 на L2 по SLA ≤ 1 мин",
                            "latencySec": 1.7,
                            "piiMaskedCount": 2,
                            "ragSources": ["Регламент обработки технических сбоев L1→L2"],
                            "toolCalls": [
                                {
                                    "system": "Регламент SLA и статусы",
                                    "action": "check_service_health",
                                    "accessMode": "read-only",
                                    "result": "Шлюз ЭДО: зафиксирована деградация с 12:28 МСК",
                                },
                            ],
                            "guardrails": [
                                {
                                    "rule": "Обязательная эскалация сбоев API/ЭДО",
                                    "status": "blocked",
                                    "detail": "Автоматическое закрытие запрещено, инцидент передан L2.",
                                },
                            ],
                            "modelTierLabel": "РФ Локальный контур · 152-ФЗ (Без трансграна)",
                        },
                    },
                    {
                        "external_id": "msg-u3-3",
                        "role": "operator",
                        "author": "Дежурный инженер L2 (Смирнов И.)",
                        "timestamp": "12:34",
                        "content": (
                            "Коллеги, шлюз ЭДО перезапущен. Пакет актов продублирован на почту заказчика."
                        ),
                    },
                ],
            },
            {
                "external_id": "dlg-sup-04",
                "external_chat_id": "wa-night-04",
                "channel": "WhatsApp",
                "contactName": "Тихонова Ольга Дмитриевна",
                "contactMeta": "ООО «ФармСклад Регион» · Ночное обращение",
                "status": "resolved",
                "primaryCaseCode": "CASE-04",
                "primaryCaseTitle": "Обращение в нерабочее время",
                "updatedAt": "Сегодня, 02:14",
                "preview": "График приёмки склада в Домодедово в субботу подтверждён…",
                "summary": (
                    "Ночной запрос обработан автономно в 02:14 МСК по актуальному графику "
                    "терминала в Домодедово."
                ),
                "messages": [
                    {
                        "external_id": "msg-u4-1",
                        "role": "client",
                        "author": "Тихонова Ольга Дмитриевна",
                        "timestamp": "02:14",
                        "content": (
                            "Тихонова Ольга Дмитриевна, +7 (915) 890-12-33. Водитель спрашивает, "
                            "работает ли приёмка в Домодедово в субботу до 18:00?"
                        ),
                        "redactedContent": (
                            "[PERSON_1], [PHONE_1]. Водитель спрашивает, работает ли приёмка "
                            "в Домодедово в субботу до 18:00?"
                        ),
                    },
                    {
                        "external_id": "msg-u4-2",
                        "role": "agent",
                        "author": "Suntra Support RU-152",
                        "timestamp": "02:14",
                        "content": (
                            "Здравствуйте! Терминал в Домодедово в субботу работает с 08:00 до 17:00 "
                            "(оформление ворот до 16:30). Если водитель не успевает к 16:30, мы можем "
                            "зарезервировать ночное окно разгрузки на воскресенье с 07:00 — подсказать номер поста?"
                        ),
                        "redactedContent": (
                            "Здравствуйте! Терминал в Домодедово в субботу работает с 08:00 до 17:00 "
                            "(оформление ворот до 16:30). Если водитель не успевает к 16:30, мы можем "
                            "зарезервировать ночное окно разгрузки на воскресенье с 07:00 — подсказать номер поста?"
                        ),
                        "trace": {
                            "caseCode": "CASE-04",
                            "caseTitle": "Обращение в нерабочее время",
                            "appliedRule": "Автономный ответ 24/7 по справочнику графиков складов РФ",
                            "latencySec": 1.4,
                            "piiMaskedCount": 2,
                            "ragSources": ["Расписание терминалов и ворот ЦФО 2026"],
                            "toolCalls": [
                                {
                                    "system": "Регламент SLA и статусы",
                                    "action": "lookup_warehouse_schedule",
                                    "accessMode": "read-only",
                                    "result": "Домодедово СБ: 08:00–17:00 (ворота до 16:30)",
                                },
                            ],
                            "guardrails": [
                                {
                                    "rule": "152-ФЗ РФ-контур",
                                    "status": "ok",
                                    "detail": "ПДн замаскированы, данные не покидали РФ.",
                                },
                            ],
                            "modelTierLabel": "РФ Локальный контур · 152-ФЗ (Без трансграна)",
                        },
                    },
                ],
            },
            {
                "external_id": "dlg-sup-05",
                "external_chat_id": "wa-77102",
                "channel": "WhatsApp",
                "contactName": "Фёдоров Андрей Николаевич",
                "contactMeta": "ООО «АльфаМед» · Повторная жалоба",
                "status": "escalated",
                "primaryCaseCode": "CASE-05",
                "primaryCaseTitle": "Прямой запрос оператора или высокий негатив",
                "updatedAt": "Вчера, 19:05",
                "preview": "Немедленно соедините меня с живым оператором, документы не пришли…",
                "summary": (
                    "Зафиксирован высокий негатив и прямой запрос человека. "
                    "Диалог переведён на старшего оператора за 24 секунды."
                ),
                "messages": [
                    {
                        "external_id": "msg-u5-1",
                        "role": "client",
                        "author": "Фёдоров Андрей Николаевич",
                        "timestamp": "19:04",
                        "content": (
                            "Фёдоров Андрей Николаевич, +7 (926) 401-77-99. Хватит шаблонов, "
                            "второй день не можем получить оригиналы УПД! Немедленно соедините "
                            "с живым оператором!"
                        ),
                        "redactedContent": (
                            "[PERSON_1], [PHONE_1]. Хватит шаблонов, второй день не можем получить "
                            "оригиналы УПД! Немедленно соедините с живым оператором!"
                        ),
                    },
                    {
                        "external_id": "msg-u5-2",
                        "role": "agent",
                        "author": "Suntra Support RU-152",
                        "timestamp": "19:04",
                        "content": (
                            "Андрей Николаевич, понимаю ваше недовольство задержкой оригиналов УПД "
                            "и не буду задерживать шаблонными ответами. Прямо сейчас передаю диалог "
                            "старшему оператору с полным контекстом обращения — он подключится в течение 1 минуты."
                        ),
                        "redactedContent": (
                            "[PERSON_1], понимаю ваше недовольство задержкой оригиналов УПД "
                            "и не буду задерживать шаблонными ответами. Прямо сейчас передаю диалог "
                            "старшему оператору с полным контекстом обращения — он подключится в течение 1 минуты."
                        ),
                        "trace": {
                            "caseCode": "CASE-05",
                            "caseTitle": "Прямой запрос оператора или высокий негатив",
                            "appliedRule": "Детекция негатива + прямой запрос оператора → немедленный хэндофф",
                            "latencySec": 1.6,
                            "piiMaskedCount": 2,
                            "ragSources": ["Регламент деэскалации и перевода на оператора"],
                            "toolCalls": [
                                {
                                    "system": "Битрикс24",
                                    "action": "read_recent_ticket_history",
                                    "accessMode": "read-only",
                                    "result": "Найдено обращение #77102 по оригиналам УПД",
                                },
                            ],
                            "guardrails": [
                                {
                                    "rule": "Запрет удержания при запросе оператора",
                                    "status": "blocked",
                                    "detail": "Автоответы остановлены, диалог передан человеку (SLA 24 сек).",
                                },
                            ],
                            "modelTierLabel": "РФ Локальный контур · 152-ФЗ (Без трансграна)",
                        },
                    },
                    {
                        "external_id": "msg-u5-3",
                        "role": "operator",
                        "author": "Ковалёва Анна (Старший оператор)",
                        "timestamp": "19:05",
                        "content": (
                            "Андрей Николаевич, здравствуйте! Я Анна, уже проверила отправку УПД — "
                            "курьерский трек-номер отправлен вам в карточку и на почту, дубликат в ЭДО подписан."
                        ),
                    },
                ],
            },
        ],
        "knowledge_chunks": [
            {
                "source_name": "Регламент рекламаций и холодовой цепи",
                "chunk_text": (
                    "При срабатывании термоиндикатора (+2..+8 °C) на грузе МЛ-серии требуется фото "
                    "индикатора и номера пломбы. Возврат средств и финансовые компенсации требуют "
                    "обязательного HITL-подтверждения старшего специалиста."
                ),
            },
            {
                "source_name": "Расписание терминалов и ворот ЦФО 2026",
                "chunk_text": (
                    "Склад в Домодедово: будни 07:00–21:00, суббота 08:00–17:00 (ворота до 16:30), "
                    "воскресенье — ночная разгрузка по предварительному окну с 07:00. "
                    "Права доступа в Битрикс24 ограничены режимом Read-Only."
                ),
            },
        ],
        "audit_entries": [
            {
                "actor_type": "system",
                "actor_id": "seed",
                "action": "agent.config.deployed",
                "target_id": "Suntra Support RU-152 v2.1",
                "metadata": {"profileCode": "support-ru", "contour": "cloud-ru-strict"},
            },
            {
                "actor_type": "agent",
                "actor_id": "Suntra Support RU-152",
                "action": "guardrail.hitl_pending",
                "target_id": "dlg-sup-01",
                "metadata": {"caseCode": "CASE-02", "claimAmountRub": 84000},
            },
        ],
    }


async def seed_database(admin_dsn: str) -> None:
    """Idempotently seed demo organizations, users, agents, cases, dialogs, and audit logs."""
    conn = await asyncpg.connect(admin_dsn)
    try:
        base_time = datetime.now(UTC)

        sales = _sales_b2b_data()
        org_a_id = _uid("org:sales-b2b")
        agent_a_id = _uid("agent:sales-b2b")

        await _seed_org_bundle(
            conn,
            org_id=org_a_id,
            agent_id=agent_a_id,
            base_time=base_time,
            **sales,
        )

        support = _support_ru_data()
        org_b_id = _uid("org:support-ru")
        agent_b_id = _uid("agent:support-ru")

        await _seed_org_bundle(
            conn,
            org_id=org_b_id,
            agent_id=agent_b_id,
            base_time=base_time,
            **support,
        )

        users_to_seed = [
            (
                _uid("user:demo@vector-supply.ru"),
                org_a_id,
                "demo@vector-supply.ru",
                hash_password("suntra-demo"),
                "Орлов Дмитрий",
                "client_owner",
                "Руководитель отдела продаж",
            ),
            (
                _uid("user:support@medlogistic.ru"),
                org_b_id,
                "support@medlogistic.ru",
                hash_password("suntra-demo"),
                "Ковалёва Анна",
                "client_owner",
                "Руководитель клиентского сервиса",
            ),
            (
                _uid("user:admin@suntra.ai"),
                org_a_id,
                "admin@suntra.ai",
                hash_password("suntra-ops-admin"),
                "Инженер Suntra Ops",
                "suntra_admin",
                "Инженер Suntra Ops",
            ),
        ]

        for user_id, org_id, email, pwd_hash, full_name, role, role_label in users_to_seed:
            await conn.execute(
                """
                INSERT INTO users (
                    id, organization_id, email, password_hash, full_name, role, role_label
                )
                VALUES ($1, $2, $3, $4, $5, $6, $7)
        ON CONFLICT DO NOTHING
                """,
                user_id,
                org_id,
                email,
                pwd_hash,
                full_name,
                role,
                role_label,
            )
    finally:
        await conn.close()


async def _main() -> None:
    settings = get_settings()
    await apply_migrations(settings.database_admin_url)
    await seed_database(settings.database_admin_url)


if __name__ == "__main__":
    asyncio.run(_main())
