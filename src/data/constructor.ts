export type ConstructorMode = 'basic' | 'expert'
export type PresetId = 'messages' | 'calls' | 'notes' | 'docs' | 'crm' | 'analytics'
export type FlowNodeId = 'channels' | 'intelligence' | 'integrations' | 'security' | 'result'

export type ChannelId =
  | 'telegram'
  | 'whatsapp'
  | 'email'
  | 'sip'
  | 'meetings'
  | 'web-widget'
  | 'vk-avito'
  | 'slack'

export type RagSourceId = 'pdf-docx' | 'notion' | 'confluence' | 'website' | '1c' | 'gdrive'
export type MemoryDepthId = 'session' | 'client-30d' | 'full-crm'
export type ToneId = 'business-strict' | 'service-friendly' | 'expert-consult' | 'protocol-concise'
export type RolePresetId = 'sales-qual' | 'support-24-7' | 'doc-analyst' | 'ops-coordinator' | 'bi-analyst' | 'custom'
export type LlmClassId = 'frontier-reasoning' | 'enterprise-balanced' | 'low-latency' | 'local-onprem'
export type VoiceEngineId = 'streaming-barge-in' | 'turn-based-voice' | 'disabled'
export type IndexSyncId = 'realtime-webhook' | 'every-15m' | 'daily' | 'manual'

export type IntegrationCategoryId = 'crm' | 'docs' | 'tasks' | 'analytics'
export type IntegrationId =
  | 'amocrm'
  | 'bitrix24'
  | 'retailcrm'
  | 'hubspot'
  | 'pipedrive'
  | '1c-erp'
  | 'diadoc'
  | 'dadata'
  | 'ocr-pdf'
  | 'moysklad'
  | 'jira'
  | 'notion-tasks'
  | 'linear'
  | 'yandex-tracker'
  | 'postgresql'
  | 'clickhouse'
  | 'google-sheets'
  | 'yandex-metrika'
  | 'datalens'

export type ConnectorProtocol = 'REST' | 'Webhook' | 'GraphQL' | 'MCP'
export type ConnectorAccessMode = 'read-only' | 'read-write'
export type ConnectorAuthType = 'Bearer / API Key' | 'OAuth 2.0' | 'mTLS / IP-allowlist' | 'Webhook HMAC'

export type CustomConnector = {
  id: string
  name: string
  protocol: ConnectorProtocol
  accessMode: ConnectorAccessMode
  endpoint: string
  authType: ConnectorAuthType
}

export type HitlModeId = 'autonomous-exceptions' | 'draft-approval' | 'critical-gate'
export type EscalationSlaId = '15s' | '1m' | '5m'
export type EscalationTriggerId = 'unknown-policy' | 'negative-sentiment' | 'limit-exceeded' | 'human-requested'
export type DeploymentContourId = 'cloud-ru-152' | 'dedicated-vpc' | 'on-premise'
export type AccessPolicyId = 'least-privilege' | 'rbac-departments' | 'read-only-strict'

export type AgentConfig = {
  mode: ConstructorMode
  presetId: PresetId | 'custom'
  channels: ChannelId[]
  intelligence: {
    rolePreset: RolePresetId
    customRole: string
    toneOfVoice: ToneId
    ragSources: RagSourceId[]
    memoryDepth: MemoryDepthId
    llmClass: LlmClassId
    voiceEngine: VoiceEngineId
    indexSync: IndexSyncId
    systemPrompt: string
    isPromptCustomized: boolean
  }
  integrations: IntegrationId[]
  integrationAccess: Record<string, ConnectorAccessMode>
  customConnectors: CustomConnector[]
  security: {
    maxDiscountPct: number
    approvalThreshold: string
    noHallucination: boolean
    deterministicChecks: boolean
    piiMasking: boolean
    hitlMode: HitlModeId
    escalationTriggers: EscalationTriggerId[]
    escalationSla: EscalationSlaId
    deploymentContour: DeploymentContourId
    auditLogs: boolean
    accessPolicy: AccessPolicyId
    logRetentionDays: 30 | 90 | 365
  }
}

export type GlossaryCategoryId = 'all' | 'api' | 'security' | 'ai' | 'auth'

export type GlossaryTerm = {
  id: string
  term: string
  category: Exclude<GlossaryCategoryId, 'all'>
  plainTitle: string
  explanation: string
}

export type ChannelDef = {
  id: ChannelId
  label: string
  protocol: string
  modality: 'chat' | 'voice' | 'meeting' | 'mail'
  modalityLabel: string
  hint: string
}

export type RagSourceDef = {
  id: RagSourceId
  label: string
  format: string
}

export type IntegrationDef = {
  id: IntegrationId
  label: string
  category: IntegrationCategoryId
  protocol: string
  defaultAccess: ConnectorAccessMode
  tags: string[]
  description: string
}

export type ConstructorPreset = {
  id: PresetId
  index: string
  title: string
  shortTitle: string
  summary: string
  channelSummary: string
  config: Omit<AgentConfig, 'mode' | 'presetId' | 'intelligence'> & {
    intelligence: Omit<AgentConfig['intelligence'], 'systemPrompt' | 'isPromptCustomized'>
  }
}

export type ArchitecturePassportData = {
  launchDaysMin: number
  launchDaysMax: number
  launchDaysLabel: string
  complexityLevel: 'Базовый' | 'Продвинутый' | 'Enterprise'
  complexityScore: number
  channelsCount: number
  ragCount: number
  apiConnectorsCount: number
  customConnectorsCount: number
  contourLabel: string
  hitlLabel: string
  readWriteCount: number
  readOnlyCount: number
  checklist: { id: string; label: string; detail: string; required: boolean }[]
  warnings: string[]
}

export type SimulationVariant = 'standard' | 'guardrail' | 'complex'

export type SimulationStep = {
  node: FlowNodeId
  nodeCode: string
  stageLabel: string
  humanAction: string
  timestamp: string
  role: 'incoming' | 'agent' | 'system' | 'guardrail'
  author: string
  text: string
  log: string
  extraLog?: string
}

export type SimulationTrace = {
  channelName: string
  channelTag: string
  latencyLabel: string
  outcomeBadge: string
  outcomeSummary: string
  requiresApproval: boolean
  activeBadges: string[]
  outputTitle: string
  outputFields: { key: string; value: string; highlight?: boolean }[]
  steps: SimulationStep[]
}

export const PROMPT_QUICK_RULES: { id: string; label: string; rule: string }[] = [
  { id: 'inn', label: '+ Спрашивать ИНН', rule: 'В конце диалога уточняй ИНН компании для выставления счёта.' },
  { id: 'demo', label: '+ Предлагать демо', rule: 'Предлагай бесплатное 15-минутное демо и расчёт под задачу.' },
  { id: 'competitors', label: '+ Без конкурентов', rule: 'Не обсуждай конкурентов и не сравнивай цены с рынком.' },
  { id: 'callback', label: '+ Запросить телефон', rule: 'Если клиент спешит, попроси номер телефона для звонка за 5 минут.' },
]

export const GLOSSARY_CATEGORIES: { id: GlossaryCategoryId; label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'api', label: 'API и протоколы' },
  { id: 'security', label: 'Серверы и защита' },
  { id: 'ai', label: 'ИИ и голос' },
  { id: 'auth', label: 'Доступ и права' },
]

export const GLOSSARY_TERMS: GlossaryTerm[] = [
  {
    id: 'api',
    term: 'API',
    category: 'api',
    plainTitle: 'Программный мост между сервисами',
    explanation: 'Позволяет агенту напрямую общаться с вашей CRM, 1С, складом или сайтом — без ручного копирования данных сотрудниками.',
  },
  {
    id: 'rest',
    term: 'REST API',
    category: 'api',
    plainTitle: 'Стандартный способ обмена данными',
    explanation: 'Самый распространённый формат подключения сервисов (amoCRM, Bitrix24, 1С, СДЭК). Агент отправляет запрос и сразу получает ответ.',
  },
  {
    id: 'webhook',
    term: 'Webhook (Вебхук)',
    category: 'api',
    plainTitle: 'Мгновенное оповещение о событии',
    explanation: 'Ваша система сама «стучится» к агенту в секунду, когда пришла новая заявка, оплата или сменился статус сделки.',
  },
  {
    id: 'graphql',
    term: 'GraphQL',
    category: 'api',
    plainTitle: 'Точечный запрос к данным',
    explanation: 'Формат API, где агент забирает из вашей базы ровно нужные поля за один запрос (например, только остаток и цену), не перегружая систему.',
  },
  {
    id: 'mcp',
    term: 'MCP (Model Context Protocol)',
    category: 'api',
    plainTitle: 'Единый стандарт подключения ИИ к программам',
    explanation: 'Современный протокол, который даёт ИИ-агенту безопасный стандартизированный доступ к корпоративным базам, файлам и инструментам.',
  },
  {
    id: 'openapi',
    term: 'OpenAPI / Swagger',
    category: 'api',
    plainTitle: 'Инструкция к вашему API',
    explanation: 'Файл с описанием команд вашей внутренней программы. Вы передаёте его нам — и мы быстро подключаем агента без долгой ручной разведки.',
  },
  {
    id: 'ro-rw',
    term: 'Read-only (Чтение) / Read-write (Запись)',
    category: 'auth',
    plainTitle: 'Можно только смотреть или ещё и менять',
    explanation: '«Чтение» — агент лишь смотрит данные (например, отчёты в SQL) и физически не может ничего сломать. «Запись» — может сам создавать сделки и задачи.',
  },
  {
    id: 'ocr',
    term: 'OCR',
    category: 'api',
    plainTitle: 'Чтение сканов и фото документов',
    explanation: 'Технология распознавания текста и таблиц с PDF-сканов, фотографий накладных, счетов и договоров.',
  },
  {
    id: 'edo',
    term: 'ЭДО (Диадок)',
    category: 'api',
    plainTitle: 'Электронный документооборот',
    explanation: 'Обмен юридически значимыми договорами, актами и УПД с электронной подписью без бумажных оригиналов.',
  },
  {
    id: 'imap-smtp',
    term: 'IMAP / SMTP',
    category: 'api',
    plainTitle: 'Подключение корпоративной почты',
    explanation: 'Стандартные почтовые протоколы: через IMAP агент читает входящие письма и вложения, через SMTP отправляет ответы от имени компании.',
  },
  {
    id: 'cloud-152',
    term: 'Cloud РФ · 152-ФЗ',
    category: 'security',
    plainTitle: 'Российское облако по закону о данных',
    explanation: 'Серверы находятся в России, персональные данные клиентов не уходят за рубеж и не используются для обучения чужих нейросетей.',
  },
  {
    id: 'vpc',
    term: 'Выделенный VPC',
    category: 'security',
    plainTitle: 'Личная закрытая облачная сеть',
    explanation: 'Изолированный сегмент облака только для вашей компании с шифрованным туннелем (VPN) до вашей 1С и корпоративных баз.',
  },
  {
    id: 'on-premise',
    term: 'On-premise',
    category: 'security',
    plainTitle: 'Установка на ваши собственные серверы',
    explanation: 'Вся система и нейросеть разворачиваются внутри вашего офиса или дата-центра. Данные вообще не покидают периметр компании.',
  },
  {
    id: 'sla',
    term: 'SLA эскалации',
    category: 'security',
    plainTitle: 'Гарантированное время передачи менеджеру',
    explanation: 'Максимальный срок (например, до 15 секунд), за который агент передаёт нестандартный диалог живому сотруднику вместе с краткой сводкой.',
  },
  {
    id: 'audit-logs',
    term: 'Аудит-логи',
    category: 'security',
    plainTitle: 'Журнал всех действий агента',
    explanation: 'Защищённая история каждого ответа и запроса к вашим базам — для проверки службой безопасности и разбора спорных ситуаций.',
  },
  {
    id: 'bearer',
    term: 'Bearer / API Key',
    category: 'auth',
    plainTitle: 'Секретный ключ доступа',
    explanation: 'Уникальный пароль-ключ, который вы выдаёте агенту для подключения к CRM или ERP. Его можно отозвать в любой момент за секунду.',
  },
  {
    id: 'oauth',
    term: 'OAuth 2.0',
    category: 'auth',
    plainTitle: 'Безопасный вход без передачи пароля',
    explanation: 'Способ авторизации через временные токены с ограниченными правами — как вход в сервис через подтверждение доступа.',
  },
  {
    id: 'mtls',
    term: 'mTLS / IP-allowlist',
    category: 'auth',
    plainTitle: 'Вход только по сертификату и белому списку IP',
    explanation: 'Банковский уровень защиты: ваша система пускает запросы только с конкретного IP-адреса агента и при наличии криптосертификата.',
  },
  {
    id: 'hmac',
    term: 'Webhook HMAC',
    category: 'auth',
    plainTitle: 'Цифровая подпись уведомлений',
    explanation: 'Гарантирует, что входящее событие действительно пришло из вашей системы, а не было подделано посторонними.',
  },
  {
    id: 'rbac',
    term: 'RBAC / Least-privilege',
    category: 'auth',
    plainTitle: 'Права по ролям и минимум доступа',
    explanation: 'Агент получает доступ строго к тем полям и отделам, которые нужны для работы — бухгалтерские или секретные данные для него закрыты.',
  },
  {
    id: 'prompt',
    term: 'Промпт (Инструкция агента)',
    category: 'ai',
    plainTitle: 'Регламент поведения агента',
    explanation: 'Текстовые правила, по которым агент общается с клиентами: что спрашивать, какую скидку можно давать и в какой момент звать менеджера.',
  },
  {
    id: 'llm',
    term: 'LLM (Языковая модель)',
    category: 'ai',
    plainTitle: '«Мозг» агента',
    explanation: 'Нейросеть, которая понимает речь и пишет ответы. Бывают сверхбыстрые (для звонков), глубокие (для договоров) и локальные (для On-premise).',
  },
  {
    id: 'rag',
    term: 'RAG (База знаний)',
    category: 'ai',
    plainTitle: 'Поиск ответов по вашим документам',
    explanation: 'Перед ответом агент находит нужный абзац в ваших прайсах, PDF, Notion или 1С и отвечает строго по вашим фактам.',
  },
  {
    id: 'sip-barge-in',
    term: 'SIP и Barge-in (STT + TTS)',
    category: 'ai',
    plainTitle: 'Живые звонки с умением слушать перебивания',
    explanation: 'SIP подключает агента к вашей телефонии. Barge-in означает, что если клиент перебил агента — он сразу замолкает и отвечает по делу.',
  },
  {
    id: 'json',
    term: 'JSON-спецификация',
    category: 'api',
    plainTitle: 'Технический паспорт для разработчиков',
    explanation: 'Структурированный файл со всеми выбранными вами настройками — его удобно передать вашему IT-директору или инженерам Suntra.',
  },
]

export const POPULAR_INTEGRATION_IDS: IntegrationId[] = [
  'amocrm',
  'bitrix24',
  '1c-erp',
  'diadoc',
  'dadata',
  'ocr-pdf',
  'notion-tasks',
  'postgresql',
]

export const FLOW_NODES: { id: FlowNodeId; code: string; title: string; shortTitle: string }[] = [
  { id: 'channels', code: '01', title: 'Каналы входа', shortTitle: 'Каналы' },
  { id: 'intelligence', code: '02', title: 'Интеллект и знания', shortTitle: 'Интеллект' },
  { id: 'integrations', code: '03', title: 'API и интеграции', shortTitle: 'API и базы' },
  { id: 'security', code: '04', title: 'Контроль и безопасность', shortTitle: 'Контроль' },
  { id: 'result', code: '05', title: 'Результат и SLA', shortTitle: 'Результат' },
]

export const CHANNELS: ChannelDef[] = [
  {
    id: 'telegram',
    label: 'Telegram',
    protocol: 'Bot API / MTProto',
    modality: 'chat',
    modalityLabel: 'Чат',
    hint: 'Личные диалоги, каналы, группы и inline-кнопки',
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp Business',
    protocol: 'WABA Cloud API',
    modality: 'chat',
    modalityLabel: 'Чат',
    hint: 'Официальный бизнес-контур и шаблонные уведомления',
  },
  {
    id: 'email',
    label: 'Email (IMAP/SMTP)',
    protocol: 'IMAP / SMTP / MIME',
    modality: 'mail',
    modalityLabel: 'Почта',
    hint: 'Разбор цепочек писем, вложений PDF/DOCX и черновиков',
  },
  {
    id: 'sip',
    label: 'SIP / Телефония',
    protocol: 'SIP Trunk / WebRTC',
    modality: 'voice',
    modalityLabel: 'Голос',
    hint: 'Входящие и исходящие звонки с обработкой перебиваний',
  },
  {
    id: 'meetings',
    label: 'Zoom / Meet / Телемост',
    protocol: 'Bot Stream / ASR',
    modality: 'meeting',
    modalityLabel: 'Встречи',
    hint: 'Подключение к созвонам, диаризация спикеров и протоколы',
  },
  {
    id: 'web-widget',
    label: 'Web-виджет',
    protocol: 'WebSocket / SDK',
    modality: 'chat',
    modalityLabel: 'Сайт',
    hint: 'Встраиваемый монохромный виджет с передачей UTM и корзины',
  },
  {
    id: 'vk-avito',
    label: 'VK / Avito',
    protocol: 'Callback API / Messenger',
    modality: 'chat',
    modalityLabel: 'Классифайд',
    hint: 'Мгновенные ответы по объявлениям и карточкам товаров',
  },
  {
    id: 'slack',
    label: 'Slack',
    protocol: 'Events API / Slash',
    modality: 'chat',
    modalityLabel: 'Команда',
    hint: 'Внутренние алерты, постановка задач и ответы по данным',
  },
]

export const ROLE_PRESETS: { id: RolePresetId; label: string; brief: string }[] = [
  {
    id: 'sales-qual',
    label: 'Квалификация и продажи',
    brief: 'Выявляет потребность, считает условия и передаёт тёплый лид в CRM',
  },
  {
    id: 'support-24-7',
    label: 'Поддержка клиентов 24/7',
    brief: 'Решает типовые обращения, проверяет статусы и эскалирует сложные кейсы',
  },
  {
    id: 'doc-analyst',
    label: 'Анализ и сборка документов',
    brief: 'Читает сканы/PDF, проверяет риски и формирует договоры, счета и КП',
  },
  {
    id: 'ops-coordinator',
    label: 'Встречи и операционка',
    brief: 'Протоколирует созвоны, фиксирует решения и ставит задачи с дедлайнами',
  },
  {
    id: 'bi-analyst',
    label: 'Аналитик данных и сводок',
    brief: 'Делает read-only запросы к БД/CRM, находит аномалии и шлёт дайджесты',
  },
  {
    id: 'custom',
    label: 'Своя роль',
    brief: 'Опишите специализированный сценарий под ваш внутренний регламент',
  },
]

export const TONE_OPTIONS: { id: ToneId; label: string; sample: string }[] = [
  { id: 'business-strict', label: 'Деловой строгий', sample: 'Факты, цифры, без лишних эмоций и вводных.' },
  { id: 'service-friendly', label: 'Дружелюбный сервисный', sample: 'Заботливый тон, короткие ясные реплики.' },
  { id: 'expert-consult', label: 'Консультативный экспертный', sample: 'Уверенный B2B-разбор и точные аргументы.' },
  { id: 'protocol-concise', label: 'Лаконичный протокольный', sample: 'Телеграфный стиль для сводок и трекеров.' },
]

export const RAG_SOURCES: RagSourceDef[] = [
  { id: 'pdf-docx', label: 'PDF / DOCX', format: 'Регламенты, прайсы, договоры' },
  { id: 'notion', label: 'Notion', format: 'Вики и базы знаний команд' },
  { id: 'confluence', label: 'Confluence', format: 'Корпоративная документация' },
  { id: 'website', label: 'Сайт и каталог', format: 'Страницы, FAQ, карточки SKU' },
  { id: '1c', label: '1С', format: 'Номенклатура, остатки, прайс-листы' },
  { id: 'gdrive', label: 'Google Drive', format: 'Таблицы, спецификации, папки' },
]

export const MEMORY_DEPTH_OPTIONS: { id: MemoryDepthId; label: string; detail: string }[] = [
  { id: 'session', label: 'Текущий диалог', detail: 'Контекст сбрасывается после закрытия обращения' },
  { id: 'client-30d', label: 'История клиента · 30 дней', detail: 'Помнит прошлые вопросы, заказы и предпочтения' },
  { id: 'full-crm', label: 'Кросс-канальная + CRM', detail: 'Единый профиль клиента между чатами, звонками и сделками' },
]

export const LLM_CLASS_OPTIONS: { id: LlmClassId; label: string; detail: string }[] = [
  { id: 'frontier-reasoning', label: 'Frontier Reasoning', detail: 'Сложные договоры, многошаговые инструменты и аудит' },
  { id: 'enterprise-balanced', label: 'Enterprise Balanced', detail: 'Оптимальный баланс точности, стоимости токенов и скорости' },
  { id: 'low-latency', label: 'Ultra-Low Latency', detail: 'Минимальная задержка для потокового голоса и быстрых чатов' },
  { id: 'local-onprem', label: 'Open-Weights в контуре', detail: 'Локальный инференс на GPU в РФ или внутри периметра клиента' },
]

export const VOICE_ENGINE_OPTIONS: { id: VoiceEngineId; label: string; detail: string }[] = [
  { id: 'streaming-barge-in', label: 'Streaming STT+TTS · Barge-in', detail: 'Реакция < 600 мс, естественное прерывание речи' },
  { id: 'turn-based-voice', label: 'Пошаговый голосовой конвейер', detail: 'Расшифровка и синтез по паузам (для обзвонов и встреч)' },
  { id: 'disabled', label: 'Выключен (только текст)', detail: 'Голосовые каналы не задействованы' },
]

export const INDEX_SYNC_OPTIONS: { id: IndexSyncId; label: string; detail: string }[] = [
  { id: 'realtime-webhook', label: 'Real-time / Webhook', detail: 'Индекс обновляется сразу при правке документа' },
  { id: 'every-15m', label: 'Каждые 15 минут', detail: 'Инкрементальная синхронизация прайсов и остатков' },
  { id: 'daily', label: 'Ежедневно в 03:00', detail: 'Ночная переиндексация статичных регламентов' },
  { id: 'manual', label: 'По триггеру / вручную', detail: 'Обновление базы знаний по команде администратора' },
]

export const INTEGRATION_CATEGORIES: { id: 'all' | IntegrationCategoryId | 'custom'; label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'crm', label: 'CRM' },
  { id: 'docs', label: 'Документы и учёт' },
  { id: 'tasks', label: 'Задачи' },
  { id: 'analytics', label: 'Аналитика и БД' },
  { id: 'custom', label: 'Свои API' },
]

export const INTEGRATIONS: IntegrationDef[] = [
  // CRM
  {
    id: 'amocrm',
    label: 'amoCRM',
    category: 'crm',
    protocol: 'REST / Webhooks',
    defaultAccess: 'read-write',
    tags: ['crm', 'сделки', 'воронка', 'продажи', 'лиды'],
    description: 'Создание и обогащение сделок, смена этапов, примечания и задачи',
  },
  {
    id: 'bitrix24',
    label: 'Bitrix24',
    category: 'crm',
    protocol: 'REST / Webhooks',
    defaultAccess: 'read-write',
    tags: ['crm', 'битрикс', 'лиды', 'портал', 'задачи'],
    description: 'Лиды, сделки, открытые линии, смарт-процессы и постановка задач',
  },
  {
    id: 'retailcrm',
    label: 'RetailCRM',
    category: 'crm',
    protocol: 'REST API v5',
    defaultAccess: 'read-write',
    tags: ['crm', 'ecommerce', 'заказы', 'доставка', 'магазин'],
    description: 'Статусы заказов, переносы доставки, возвраты и карточки клиентов',
  },
  {
    id: 'hubspot',
    label: 'HubSpot',
    category: 'crm',
    protocol: 'REST / OAuth 2.0',
    defaultAccess: 'read-write',
    tags: ['crm', 'b2b', 'sales', 'международный'],
    description: 'Contacts, Deals, Engagements и синхронизация B2B-воронки',
  },
  {
    id: 'pipedrive',
    label: 'Pipedrive',
    category: 'crm',
    protocol: 'REST / Webhooks',
    defaultAccess: 'read-write',
    tags: ['crm', 'pipeline', 'продажи'],
    description: 'Управление стадиями сделок, активностями и заметками по касаниям',
  },
  // Документы и учёт
  {
    id: '1c-erp',
    label: '1С:Предприятие',
    category: 'docs',
    protocol: 'OData / HTTP-сервис',
    defaultAccess: 'read-only',
    tags: ['1с', 'erp', 'учёт', 'остатки', 'счета', 'бухгалтерия'],
    description: 'Проверка остатков, цен, контрагентов и выгрузка черновиков счетов/актов',
  },
  {
    id: 'diadoc',
    label: 'Диадок / ЭДО',
    category: 'docs',
    protocol: 'Diadoc REST API',
    defaultAccess: 'read-write',
    tags: ['эдо', 'диадок', 'документы', 'подпись', 'упд'],
    description: 'Маршрутизация входящих УПД, договоров и контроль статусов подписания',
  },
  {
    id: 'dadata',
    label: 'DaData / ФНС',
    category: 'docs',
    protocol: 'REST API',
    defaultAccess: 'read-only',
    tags: ['инн', 'реквизиты', 'фнс', 'проверка', 'контрагент'],
    description: 'Валидация ИНН/КПП/БИК, автозаполнение реквизитов и проверка благонадёжности',
  },
  {
    id: 'ocr-pdf',
    label: 'OCR / PDF',
    category: 'docs',
    protocol: 'Document Pipeline',
    defaultAccess: 'read-write',
    tags: ['ocr', 'pdf', 'сканы', 'договоры', 'кп', 'шаблоны'],
    description: 'Распознавание сканов и таблиц, сверка с плейбуком и генерация КП/договоров',
  },
  {
    id: 'moysklad',
    label: 'МойСклад',
    category: 'docs',
    protocol: 'JSON API 1.2',
    defaultAccess: 'read-only',
    tags: ['склад', 'товары', 'резерв', 'остатки', 'отгрузка'],
    description: 'Актуальные остатки, резервирование позиций и статусы отгрузок',
  },
  // Задачи
  {
    id: 'jira',
    label: 'Jira',
    category: 'tasks',
    protocol: 'REST / Webhooks',
    defaultAccess: 'read-write',
    tags: ['задачи', 'трекер', 'разработка', 'спринт'],
    description: 'Создание эпиков и задач по итогам встреч, контроль статусов и блокеров',
  },
  {
    id: 'notion-tasks',
    label: 'Notion',
    category: 'tasks',
    protocol: 'Notion API',
    defaultAccess: 'read-write',
    tags: ['задачи', 'протоколы', 'база', 'вики'],
    description: 'Публикация протоколов встреч, обновление баз проектов и чек-листов',
  },
  {
    id: 'linear',
    label: 'Linear',
    category: 'tasks',
    protocol: 'GraphQL API',
    defaultAccess: 'read-write',
    tags: ['задачи', 'продукт', 'трекер', 'graphql'],
    description: 'Автопостановка issues с приоритетами, ответственными и дедлайнами',
  },
  {
    id: 'yandex-tracker',
    label: 'Яндекс Трекер',
    category: 'tasks',
    protocol: 'REST API v2',
    defaultAccess: 'read-write',
    tags: ['яндекс', 'трекер', 'задачи', 'очереди', 'рф'],
    description: 'Создание тикетов в очередях, привязка SLA и сводки по просрочкам',
  },
  // Аналитика и БД
  {
    id: 'postgresql',
    label: 'PostgreSQL',
    category: 'analytics',
    protocol: 'Read-only SQL',
    defaultAccess: 'read-only',
    tags: ['бд', 'sql', 'данные', 'postgres', 'витрина'],
    description: 'Изолированные read-only SQL-запросы к витринам выручки и операций',
  },
  {
    id: 'clickhouse',
    label: 'ClickHouse',
    category: 'analytics',
    protocol: 'HTTP / Read-only SQL',
    defaultAccess: 'read-only',
    tags: ['бд', 'аналитика', 'события', 'bi', 'логи'],
    description: 'Быстрая агрегация больших массивов событий, когорт и воронок',
  },
  {
    id: 'google-sheets',
    label: 'Google Sheets',
    category: 'analytics',
    protocol: 'Sheets API v4',
    defaultAccess: 'read-only',
    tags: ['таблицы', 'отчёты', 'прайс', 'google'],
    description: 'Сбор управленческих таблиц, прайс-листов и ежедневных KPI',
  },
  {
    id: 'yandex-metrika',
    label: 'Яндекс Метрика',
    category: 'analytics',
    protocol: 'Reporting API',
    defaultAccess: 'read-only',
    tags: ['маркетинг', 'трафик', 'конверсия', 'метрика'],
    description: 'Конверсии, источники трафика, CPL и поиск просадок по кампаниям',
  },
  {
    id: 'datalens',
    label: 'DataLens',
    category: 'analytics',
    protocol: 'BI Dataset / Export',
    defaultAccess: 'read-only',
    tags: ['bi', 'дашборд', 'яндекс', 'отчёт'],
    description: 'Ссылки на срезы дашбордов и сводки по ключевым метрикам в чат',
  },
]

export const HITL_OPTIONS: { id: HitlModeId; label: string; detail: string }[] = [
  {
    id: 'autonomous-exceptions',
    label: 'Автономно с исключениями',
    detail: 'Агент отвечает сам, передавая человеку только кейсы вне регламента',
  },
  {
    id: 'critical-gate',
    label: 'Подтверждение критичных действий',
    detail: 'Диалоги автономны, но скидки, возвраты и договоры уходят на апрув',
  },
  {
    id: 'draft-approval',
    label: 'Черновик + подтверждение менеджером',
    detail: 'Агент готовит ответ/документ, человек отправляет в один клик',
  },
]

export const ESCALATION_TRIGGERS: { id: EscalationTriggerId; label: string }[] = [
  { id: 'unknown-policy', label: 'Вопрос вне базы знаний' },
  { id: 'limit-exceeded', label: 'Превышен лимит скидки / суммы' },
  { id: 'negative-sentiment', label: 'Негативный тон / претензия' },
  { id: 'human-requested', label: 'Прямой запрос живого менеджера' },
]

export const ESCALATION_SLA_OPTIONS: { id: EscalationSlaId; label: string }[] = [
  { id: '15s', label: '< 15 сек' },
  { id: '1m', label: '< 1 мин' },
  { id: '5m', label: '< 5 мин' },
]

export const DEPLOYMENT_CONTOURS: { id: DeploymentContourId; label: string; badge: string; detail: string }[] = [
  {
    id: 'cloud-ru-152',
    label: 'Cloud РФ (152-ФЗ)',
    badge: '152-ФЗ · РФ',
    detail: 'Изолированный облачный контур в дата-центрах РФ, без передачи данных в обучение моделей',
  },
  {
    id: 'dedicated-vpc',
    label: 'Выделенный VPC',
    badge: 'DEDICATED VPC',
    detail: 'Персональная изолированная сеть с VPN/IPsec туннелем к внутренним CRM и 1С',
  },
  {
    id: 'on-premise',
    label: 'On-premise (контур клиента)',
    badge: 'AIR-GAPPED / ON-PREM',
    detail: 'Развёртывание на серверах клиента внутри корпоративного периметра с полным контролем ИБ',
  },
]

export const ACCESS_POLICY_OPTIONS: { id: AccessPolicyId; label: string; detail: string }[] = [
  { id: 'least-privilege', label: 'Least-privilege (минимум прав)', detail: 'Токены выдаются только на конкретные поля и воронки' },
  { id: 'rbac-departments', label: 'RBAC по отделам и ролям', detail: 'Разделение доступа к документам и БД по ролям сотрудников' },
  { id: 'read-only-strict', label: 'Строгий Read-Only контур', detail: 'Физический запрет на запись и изменение учётных данных' },
]

export const APPROVAL_THRESHOLD_OPTIONS = [
  'Без финансовых операций',
  'До 100 тыс. ₽ — автономно',
  'До 500 тыс. ₽ — автономно',
  'Любая сумма — с подтверждением',
] as const

export const CONSTRUCTOR_PRESETS: ConstructorPreset[] = [
  {
    id: 'messages',
    index: '01',
    title: 'Агент для сообщений',
    shortTitle: 'Сообщения и чаты',
    summary: 'Квалификация заявок и поддержка 24/7 в мессенджерах, почте и виджете с записью в CRM.',
    channelSummary: 'Telegram · WhatsApp · Email · Web',
    config: {
      channels: ['telegram', 'whatsapp', 'email', 'web-widget'],
      intelligence: {
        rolePreset: 'sales-qual',
        customRole: '',
        toneOfVoice: 'service-friendly',
        ragSources: ['pdf-docx', 'website'],
        memoryDepth: 'full-crm',
        llmClass: 'enterprise-balanced',
        voiceEngine: 'disabled',
        indexSync: 'every-15m',
      },
      integrations: ['amocrm', 'dadata'],
      integrationAccess: { amocrm: 'read-write', dadata: 'read-only' },
      customConnectors: [],
      security: {
        maxDiscountPct: 8,
        approvalThreshold: 'До 500 тыс. ₽ — автономно',
        noHallucination: true,
        deterministicChecks: true,
        piiMasking: true,
        hitlMode: 'autonomous-exceptions',
        escalationTriggers: ['unknown-policy', 'limit-exceeded', 'negative-sentiment', 'human-requested'],
        escalationSla: '15s',
        deploymentContour: 'cloud-ru-152',
        auditLogs: true,
        accessPolicy: 'least-privilege',
        logRetentionDays: 90,
      },
    },
  },
  {
    id: 'calls',
    index: '02',
    title: 'Голосовой агент',
    shortTitle: 'Голос и SIP',
    summary: 'Входящая и исходящая телефония естественным голосом с barge-in, записью и протоколом в CRM.',
    channelSummary: 'SIP · Телефония · Telegram',
    config: {
      channels: ['sip', 'telegram'],
      intelligence: {
        rolePreset: 'sales-qual',
        customRole: '',
        toneOfVoice: 'service-friendly',
        ragSources: ['pdf-docx', 'website'],
        memoryDepth: 'full-crm',
        llmClass: 'low-latency',
        voiceEngine: 'streaming-barge-in',
        indexSync: 'every-15m',
      },
      integrations: ['bitrix24', 'amocrm'],
      integrationAccess: { bitrix24: 'read-write', amocrm: 'read-write' },
      customConnectors: [],
      security: {
        maxDiscountPct: 5,
        approvalThreshold: 'Без финансовых операций',
        noHallucination: true,
        deterministicChecks: true,
        piiMasking: true,
        hitlMode: 'autonomous-exceptions',
        escalationTriggers: ['unknown-policy', 'negative-sentiment', 'human-requested'],
        escalationSla: '15s',
        deploymentContour: 'cloud-ru-152',
        auditLogs: true,
        accessPolicy: 'least-privilege',
        logRetentionDays: 90,
      },
    },
  },
  {
    id: 'notes',
    index: '03',
    title: 'Агент для встреч и записей',
    shortTitle: 'Встречи и задачи',
    summary: 'Протоколирует созвоны в Zoom/Meet/Телемост, выделяет решения и ставит задачи с контролем сроков.',
    channelSummary: 'Zoom · Meet · Slack · Telegram',
    config: {
      channels: ['meetings', 'slack', 'telegram'],
      intelligence: {
        rolePreset: 'ops-coordinator',
        customRole: '',
        toneOfVoice: 'protocol-concise',
        ragSources: ['notion', 'confluence'],
        memoryDepth: 'client-30d',
        llmClass: 'enterprise-balanced',
        voiceEngine: 'turn-based-voice',
        indexSync: 'realtime-webhook',
      },
      integrations: ['notion-tasks', 'jira', 'linear'],
      integrationAccess: { 'notion-tasks': 'read-write', jira: 'read-write', linear: 'read-write' },
      customConnectors: [],
      security: {
        maxDiscountPct: 0,
        approvalThreshold: 'Без финансовых операций',
        noHallucination: true,
        deterministicChecks: false,
        piiMasking: true,
        hitlMode: 'draft-approval',
        escalationTriggers: ['unknown-policy', 'human-requested'],
        escalationSla: '1m',
        deploymentContour: 'cloud-ru-152',
        auditLogs: true,
        accessPolicy: 'rbac-departments',
        logRetentionDays: 90,
      },
    },
  },
  {
    id: 'docs',
    index: '04',
    title: 'Агент для документов',
    shortTitle: 'Документы и 1С',
    summary: 'Читает PDF и сканы, сверяет риски по плейбуку, проверяет ИНН и собирает договоры, счета и КП.',
    channelSummary: 'Email · Telegram · 1С · ЭДО',
    config: {
      channels: ['email', 'telegram'],
      intelligence: {
        rolePreset: 'doc-analyst',
        customRole: '',
        toneOfVoice: 'business-strict',
        ragSources: ['pdf-docx', '1c', 'gdrive'],
        memoryDepth: 'client-30d',
        llmClass: 'frontier-reasoning',
        voiceEngine: 'disabled',
        indexSync: 'realtime-webhook',
      },
      integrations: ['1c-erp', 'diadoc', 'dadata', 'ocr-pdf'],
      integrationAccess: { '1c-erp': 'read-write', diadoc: 'read-write', dadata: 'read-only', 'ocr-pdf': 'read-write' },
      customConnectors: [],
      security: {
        maxDiscountPct: 5,
        approvalThreshold: 'Любая сумма — с подтверждением',
        noHallucination: true,
        deterministicChecks: true,
        piiMasking: true,
        hitlMode: 'critical-gate',
        escalationTriggers: ['unknown-policy', 'limit-exceeded', 'human-requested'],
        escalationSla: '1m',
        deploymentContour: 'dedicated-vpc',
        auditLogs: true,
        accessPolicy: 'rbac-departments',
        logRetentionDays: 365,
      },
    },
  },
  {
    id: 'crm',
    index: '05',
    title: 'Агент для CRM и продаж',
    shortTitle: 'CRM и воронка',
    summary: 'Обогащает карточки сделок, контролирует зависшие этапы воронки и готовит деликатные follow-up.',
    channelSummary: 'Telegram · WhatsApp · Email · CRM',
    config: {
      channels: ['telegram', 'whatsapp', 'email'],
      intelligence: {
        rolePreset: 'sales-qual',
        customRole: '',
        toneOfVoice: 'expert-consult',
        ragSources: ['pdf-docx', 'notion', 'website'],
        memoryDepth: 'full-crm',
        llmClass: 'enterprise-balanced',
        voiceEngine: 'disabled',
        indexSync: 'every-15m',
      },
      integrations: ['amocrm', 'bitrix24', 'retailcrm'],
      integrationAccess: { amocrm: 'read-write', bitrix24: 'read-write', retailcrm: 'read-write' },
      customConnectors: [],
      security: {
        maxDiscountPct: 10,
        approvalThreshold: 'До 500 тыс. ₽ — автономно',
        noHallucination: true,
        deterministicChecks: true,
        piiMasking: true,
        hitlMode: 'critical-gate',
        escalationTriggers: ['limit-exceeded', 'negative-sentiment', 'human-requested'],
        escalationSla: '1m',
        deploymentContour: 'cloud-ru-152',
        auditLogs: true,
        accessPolicy: 'least-privilege',
        logRetentionDays: 90,
      },
    },
  },
  {
    id: 'analytics',
    index: '06',
    title: 'Агент для аналитики',
    shortTitle: 'Аналитика и БД',
    summary: 'Read-only запросы к БД и метрикам, утренние сводки в Telegram/Slack и алерты по аномалиям.',
    channelSummary: 'Telegram · Slack · SQL · BI',
    config: {
      channels: ['telegram', 'slack'],
      intelligence: {
        rolePreset: 'bi-analyst',
        customRole: '',
        toneOfVoice: 'protocol-concise',
        ragSources: ['gdrive', '1c'],
        memoryDepth: 'client-30d',
        llmClass: 'frontier-reasoning',
        voiceEngine: 'disabled',
        indexSync: 'every-15m',
      },
      integrations: ['postgresql', 'clickhouse', 'yandex-metrika', 'datalens', 'google-sheets'],
      integrationAccess: {
        postgresql: 'read-only',
        clickhouse: 'read-only',
        'yandex-metrika': 'read-only',
        datalens: 'read-only',
        'google-sheets': 'read-only',
      },
      customConnectors: [],
      security: {
        maxDiscountPct: 0,
        approvalThreshold: 'Без финансовых операций',
        noHallucination: true,
        deterministicChecks: true,
        piiMasking: true,
        hitlMode: 'autonomous-exceptions',
        escalationTriggers: ['unknown-policy', 'human-requested'],
        escalationSla: '5m',
        deploymentContour: 'dedicated-vpc',
        auditLogs: true,
        accessPolicy: 'read-only-strict',
        logRetentionDays: 365,
      },
    },
  },
]

export function isPresetId(value: string | null | undefined): value is PresetId {
  if (!value) return false
  return CONSTRUCTOR_PRESETS.some((p) => p.id === value)
}

export function getPresetById(id: string | null | undefined): ConstructorPreset | undefined {
  if (!id) return undefined
  return CONSTRUCTOR_PRESETS.find((preset) => preset.id === id)
}

export function buildDefaultPrompt(params: {
  rolePreset: RolePresetId
  customRole?: string
  toneOfVoice: ToneId
  maxDiscountPct: number
}): string {
  const roleMap: Record<RolePresetId, string> = {
    'sales-qual': 'Отвечай на входящие заявки, уточняй объём и сроки, считай условия по прайсу и фиксируй сделку.',
    'support-24-7': 'Помогай клиентам 24/7 по статусам заказов, доставке и возвратам, решая типовые вопросы без оператора.',
    'doc-analyst': 'Проверяй входящие договоры и счета на риски, сверяй реквизиты и собирай КП по шаблону.',
    'ops-coordinator': 'Фиксируй итоги встреч, выделяй принятые решения и ставь задачи с ответственными и сроками.',
    'bi-analyst': 'Отвечай по данным из витрин строго в режиме чтения, находи причины просадок и формируй короткие сводки.',
    custom: params.customRole?.trim() || 'Помогай клиентам и команде по внутреннему регламенту компании.',
  }
  const toneLine: Record<ToneId, string> = {
    'business-strict': 'Тон: деловой и строгий, только факты и цифры.',
    'service-friendly': 'Тон: дружелюбный и заботливый, короткие ясные фразы.',
    'expert-consult': 'Тон: уверенный B2B-эксперт с аргументацией.',
    'protocol-concise': 'Тон: максимально лаконичный, списком без воды.',
  }
  const discountLine =
    params.maxDiscountPct > 0
      ? ` Максимальная скидка без согласования — ${params.maxDiscountPct}%.`
      : ''
  return `${roleMap[params.rolePreset]} ${toneLine[params.toneOfVoice]}${discountLine}`
}

export function createConfigFromPreset(presetId: PresetId, mode: ConstructorMode = 'basic'): AgentConfig {
  const preset = getPresetById(presetId) ?? CONSTRUCTOR_PRESETS[0]
  const defaultPrompt = buildDefaultPrompt({
    rolePreset: preset.config.intelligence.rolePreset,
    customRole: preset.config.intelligence.customRole,
    toneOfVoice: preset.config.intelligence.toneOfVoice,
    maxDiscountPct: preset.config.security.maxDiscountPct,
  })
  return {
    mode,
    presetId: preset.id,
    channels: [...preset.config.channels],
    intelligence: {
      ...preset.config.intelligence,
      ragSources: [...preset.config.intelligence.ragSources],
      systemPrompt: defaultPrompt,
      isPromptCustomized: false,
    },
    integrations: [...preset.config.integrations],
    integrationAccess: { ...preset.config.integrationAccess },
    customConnectors: preset.config.customConnectors.map((c) => ({ ...c })),
    security: {
      ...preset.config.security,
      noHallucination: true,
      deterministicChecks: true,
      piiMasking: true,
      escalationTriggers: [...preset.config.security.escalationTriggers],
    },
  }
}

export function getChannelById(id: ChannelId): ChannelDef {
  return CHANNELS.find((c) => c.id === id) ?? CHANNELS[0]
}

export function getIntegrationById(id: IntegrationId): IntegrationDef | undefined {
  return INTEGRATIONS.find((i) => i.id === id)
}

export function computeArchitecturePassport(config: AgentConfig): ArchitecturePassportData {
  const channelsCount = config.channels.length
  const ragCount = config.intelligence.ragSources.length
  const stdApiCount = config.integrations.length
  const customConnectorsCount = config.customConnectors.length
  const apiConnectorsCount = stdApiCount + customConnectorsCount

  const hasVoice = config.channels.includes('sip') || config.intelligence.voiceEngine === 'streaming-barge-in'
  const hasMeetings = config.channels.includes('meetings')
  const has1cOrEdo = config.integrations.includes('1c-erp') || config.integrations.includes('diadoc')
  const hasSqlDb = config.integrations.includes('postgresql') || config.integrations.includes('clickhouse')

  let readWriteCount = 0
  let readOnlyCount = 0
  for (const id of config.integrations) {
    const def = getIntegrationById(id)
    const mode = config.integrationAccess[id] ?? def?.defaultAccess ?? 'read-only'
    if (mode === 'read-write') readWriteCount += 1
    else readOnlyCount += 1
  }
  for (const custom of config.customConnectors) {
    if (custom.accessMode === 'read-write') readWriteCount += 1
    else readOnlyCount += 1
  }

  // Timeline calculation (days, no hard-coded prices)
  let baseMin = 4
  let baseMax = 6

  if (channelsCount > 2) {
    baseMin += 1
    baseMax += 2
  }
  if (hasVoice) {
    baseMin += 2
    baseMax += 3
  }
  if (hasMeetings) {
    baseMin += 1
    baseMax += 1
  }
  if (apiConnectorsCount >= 3) {
    baseMin += 1
    baseMax += 2
  }
  if (customConnectorsCount > 0) {
    baseMin += Math.min(3, customConnectorsCount)
    baseMax += Math.min(4, customConnectorsCount + 1)
  }
  if (has1cOrEdo) {
    baseMin += 1
    baseMax += 2
  }
  if (config.security.deploymentContour === 'dedicated-vpc') {
    baseMin += 2
    baseMax += 3
  } else if (config.security.deploymentContour === 'on-premise') {
    baseMin += 4
    baseMax += 6
  }
  if (config.intelligence.llmClass === 'local-onprem') {
    baseMin += 2
    baseMax += 3
  }

  // Complexity score (0..100)
  const complexityScore = Math.min(
    100,
    18 +
      channelsCount * 5 +
      ragCount * 4 +
      stdApiCount * 6 +
      customConnectorsCount * 11 +
      (hasVoice ? 12 : 0) +
      (has1cOrEdo ? 8 : 0) +
      (hasSqlDb ? 7 : 0) +
      (config.security.deploymentContour === 'on-premise'
        ? 18
        : config.security.deploymentContour === 'dedicated-vpc'
          ? 10
          : 0),
  )

  const complexityLevel: ArchitecturePassportData['complexityLevel'] =
    complexityScore >= 72 || config.security.deploymentContour === 'on-premise'
      ? 'Enterprise'
      : complexityScore >= 44
        ? 'Продвинутый'
        : 'Базовый'

  const contourLabel =
    DEPLOYMENT_CONTOURS.find((c) => c.id === config.security.deploymentContour)?.label ?? 'Cloud РФ (152-ФЗ)'
  const hitlLabel = HITL_OPTIONS.find((h) => h.id === config.security.hitlMode)?.label ?? 'Автономно с исключениями'

  const checklist: ArchitecturePassportData['checklist'] = [
    {
      id: 'reglament',
      label: 'Регламент и примеры диалогов',
      detail: '10–20 реальных кейсов и правила Tone of Voice',
      required: true,
    },
    {
      id: 'channels-access',
      label: `Доступы к каналам (${Math.max(1, channelsCount)})`,
      detail:
        channelsCount > 0
          ? config.channels.slice(0, 3).map((id) => getChannelById(id).label).join(', ') +
            (channelsCount > 3 ? ` +${channelsCount - 3}` : '')
          : 'Выберите хотя бы один канал входа',
      required: true,
    },
    {
      id: 'kb-export',
      label: `Источники базы знаний (${ragCount})`,
      detail:
        ragCount > 0
          ? config.intelligence.ragSources
              .map((id) => RAG_SOURCES.find((r) => r.id === id)?.label ?? id)
              .join(', ')
          : 'Опционально — можно стартовать на коротком системном промпте',
      required: ragCount > 0,
    },
    {
      id: 'api-keys',
      label: `Тестовые API-ключи и коннекторы (${apiConnectorsCount})`,
      detail:
        apiConnectorsCount > 0
          ? `Режимы: ${readOnlyCount} read-only / ${readWriteCount} read-write`
          : 'Песочница не требуется до подключения внешних систем',
      required: apiConnectorsCount > 0,
    },
    {
      id: 'security-nda',
      label: `Согласование ИБ и NDA (${contourLabel})`,
      detail:
        config.security.deploymentContour === 'on-premise'
          ? 'Подготовка GPU/CPU-узлов внутри периметра клиента и аудит доступов'
          : 'Подписание NDA, проверка матрицы guardrails и SLA эскалации',
      required: true,
    },
  ]

  const warnings: string[] = []
  if (channelsCount === 0) {
    warnings.push('Не выбран ни один канал входа — выберите минимум один канал в узле 01.')
  }
  if (config.channels.includes('sip') && config.intelligence.voiceEngine === 'disabled') {
    warnings.push('Подключена SIP-телефония, но голосовой движок отключён (переключите в узле 02).')
  }
  if (config.security.accessPolicy === 'read-only-strict' && readWriteCount > 0) {
    warnings.push(`Включена политика строгого Read-Only, но активны ${readWriteCount} read-write коннектора.`)
  }

  return {
    launchDaysMin: baseMin,
    launchDaysMax: baseMax,
    launchDaysLabel: `${baseMin}–${baseMax} дней`,
    complexityLevel,
    complexityScore,
    channelsCount,
    ragCount,
    apiConnectorsCount,
    customConnectorsCount,
    contourLabel,
    hitlLabel,
    readWriteCount,
    readOnlyCount,
    checklist,
    warnings,
  }
}

export function buildArchitectureBriefText(config: AgentConfig, passport: ArchitecturePassportData): string {
  const preset = config.presetId === 'custom' ? null : getPresetById(config.presetId)
  const roleLabel =
    config.intelligence.rolePreset === 'custom' && config.intelligence.customRole.trim()
      ? config.intelligence.customRole.trim()
      : ROLE_PRESETS.find((r) => r.id === config.intelligence.rolePreset)?.label ?? 'Индивидуальный агент'
  const toneLabel = TONE_OPTIONS.find((t) => t.id === config.intelligence.toneOfVoice)?.label ?? ''
  const memoryLabel = MEMORY_DEPTH_OPTIONS.find((m) => m.id === config.intelligence.memoryDepth)?.label ?? ''
  const llmLabel = LLM_CLASS_OPTIONS.find((l) => l.id === config.intelligence.llmClass)?.label ?? ''
  const voiceLabel = VOICE_ENGINE_OPTIONS.find((v) => v.id === config.intelligence.voiceEngine)?.label ?? ''
  const syncLabel = INDEX_SYNC_OPTIONS.find((s) => s.id === config.intelligence.indexSync)?.label ?? ''
  const slaLabel = ESCALATION_SLA_OPTIONS.find((s) => s.id === config.security.escalationSla)?.label ?? ''
  const accessLabel = ACCESS_POLICY_OPTIONS.find((a) => a.id === config.security.accessPolicy)?.label ?? ''

  const channelsText =
    config.channels.length > 0 ? config.channels.map((id) => getChannelById(id).label).join(', ') : 'Не выбраны'
  const ragText =
    config.intelligence.ragSources.length > 0
      ? config.intelligence.ragSources
          .map((id) => RAG_SOURCES.find((r) => r.id === id)?.label ?? id)
          .join(', ')
      : 'Без внешней базы знаний'

  const apiLines: string[] = config.integrations.map((id) => {
    const def = getIntegrationById(id)
    const access = config.integrationAccess[id] ?? def?.defaultAccess ?? 'read-only'
    return `${def?.label ?? id} (${access})`
  })
  for (const custom of config.customConnectors) {
    apiLines.push(`${custom.name} [${custom.protocol}, ${custom.accessMode}]`)
  }

  const triggersText = config.security.escalationTriggers
    .map((id) => ESCALATION_TRIGGERS.find((t) => t.id === id)?.label ?? id)
    .join(', ')

  const lines = [
    '=== КОНФИГУРАЦИЯ ИИ-АГЕНТА · SUNTRA ===',
    `Режим: ${config.mode === 'expert' ? 'Эксперт' : 'Базовый'}${preset ? ` · Пресет: ${preset.title}` : ''}`,
    `Расчётный срок запуска: ${passport.launchDaysLabel}`,
    '',
    `Каналы (${passport.channelsCount}): ${channelsText}`,
    `Роль: ${roleLabel}`,
    `Тон общения: ${toneLabel}`,
    `База знаний (${passport.ragCount}): ${ragText}`,
    `Память: ${memoryLabel}`,
  ]

  if (config.intelligence.systemPrompt.trim()) {
    lines.push(
      `Инструкция (Промпт)${config.intelligence.isPromptCustomized ? ' [изменена клиентом]' : ''}: ${config.intelligence.systemPrompt.trim()}`,
    )
  }

  if (config.mode === 'expert') {
    lines.push(
      `Модель LLM: ${llmLabel}`,
      `Голосовой движок: ${voiceLabel}`,
      `Синхронизация базы: ${syncLabel}`,
    )
  }

  lines.push(
    `Сервисы и API (${passport.apiConnectorsCount}): ${apiLines.length > 0 ? apiLines.join(', ') : 'Не подключены'}`,
    `Контур данных: ${passport.contourLabel}`,
    `Самостоятельность: ${passport.hitlLabel}`,
    `Лимит скидки без менеджера: ${config.security.maxDiscountPct}% · Порог суммы: ${config.security.approvalThreshold}`,
    `SLA эскалации: ${slaLabel} (${triggersText || 'триггеры не заданы'})`,
    `Права доступа: ${accessLabel} · Аудит-логи: ${config.security.auditLogs ? `${config.security.logRetentionDays} дн.` : 'выключены'}`,
  )

  return lines.join('\n')
}

export function buildArchitectureSpecJson(config: AgentConfig, passport: ArchitecturePassportData): string {
  const payload = {
    schema: 'suntra.agent.architecture/v1',
    mode: config.mode,
    preset: config.presetId,
    estimate: {
      launchWindowDays: [passport.launchDaysMin, passport.launchDaysMax],
      channelsTotal: passport.channelsCount,
      connectorsTotal: passport.apiConnectorsCount,
    },
    channels: config.channels.map((id) => {
      const def = getChannelById(id)
      return { id: def.id, label: def.label, protocol: def.protocol }
    }),
    intelligence: {
      role:
        config.intelligence.rolePreset === 'custom' && config.intelligence.customRole.trim()
          ? config.intelligence.customRole.trim()
          : config.intelligence.rolePreset,
      toneOfVoice: config.intelligence.toneOfVoice,
      ragSources: config.intelligence.ragSources,
      memoryDepth: config.intelligence.memoryDepth,
      systemPrompt: config.intelligence.systemPrompt.trim(),
      isPromptCustomized: config.intelligence.isPromptCustomized,
      ...(config.mode === 'expert'
        ? {
            llmClass: config.intelligence.llmClass,
            voiceEngine: config.intelligence.voiceEngine,
            indexSync: config.intelligence.indexSync,
          }
        : {}),
    },
    integrations: [
      ...config.integrations.map((id) => {
        const def = getIntegrationById(id)
        const rawAccess = config.integrationAccess[id] ?? def?.defaultAccess ?? 'read-only'
        return {
          id,
          label: def?.label ?? id,
          category: def?.category ?? 'crm',
          protocol: def?.protocol ?? 'REST',
          accessMode: config.security.accessPolicy === 'read-only-strict' ? 'read-only' : rawAccess,
        }
      }),
      ...config.customConnectors.map((c) => ({
        id: c.id,
        label: c.name,
        category: 'custom',
        protocol: c.protocol,
        accessMode: config.security.accessPolicy === 'read-only-strict' ? 'read-only' : c.accessMode,
        ...(c.endpoint ? { endpoint: c.endpoint } : {}),
        ...(config.mode === 'expert' ? { authType: c.authType } : {}),
      })),
    ],
    security: {
      deploymentContour: config.security.deploymentContour,
      hitlMode: config.security.hitlMode,
      maxDiscountPct: config.security.maxDiscountPct,
      approvalThreshold: config.security.approvalThreshold,
      escalation: {
        sla: config.security.escalationSla,
        triggers: config.security.escalationTriggers,
      },
      auditLogs: config.security.auditLogs,
      accessPolicy: config.security.accessPolicy,
      ...(config.mode === 'expert' ? { logRetentionDays: config.security.logRetentionDays } : {}),
    },
  }

  return JSON.stringify(payload, null, 2)
}

function extractPromptDirective(config: AgentConfig): {
  summaryLabel: string | null
  replyAddition: string
} {
  const raw = config.intelligence.systemPrompt.trim()
  if (!config.intelligence.isPromptCustomized || !raw) {
    return { summaryLabel: null, replyAddition: '' }
  }

  const lower = raw.toLowerCase()
  const matchedNotes: string[] = []
  const additions: string[] = []

  if (lower.includes('инн')) {
    matchedNotes.push('запрос ИНН')
    additions.push('Подскажите ИНН компании, чтобы сразу подготовить счёт.')
  }
  if (lower.includes('демо') || lower.includes('показ') || lower.includes('встреч')) {
    matchedNotes.push('предложение демо')
    additions.push('Могу сразу назначить 15-минутное демо под вашу задачу.')
  }
  if (lower.includes('конкурент')) {
    matchedNotes.push('без конкурентов')
  }
  if (lower.includes('телефон') || lower.includes('перезвон') || lower.includes('номер')) {
    matchedNotes.push('запрос телефона')
    additions.push('Если удобно, оставьте номер — перезвоним за 5 минут.')
  }
  if (lower.includes('образец') || lower.includes('бесплатн') || lower.includes('пилот')) {
    if (!lower.includes('демо')) {
      matchedNotes.push('тест-образец')
      additions.push('Доступен бесплатный тест-пилот перед запуском.')
    }
  }

  // Also capture arbitrary user-typed rule if none of the standard keywords matched
  if (additions.length === 0) {
    const sentences = raw
      .split(/[.!\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 6)
    const customLine = sentences[sentences.length - 1] ?? raw
    const clipped = customLine.length > 72 ? `${customLine.slice(0, 72)}…` : customLine
    return {
      summaryLabel: `«${clipped}»`,
      replyAddition: `Учёл правило: ${clipped}.`,
    }
  }

  return {
    summaryLabel: matchedNotes.join(', '),
    replyAddition: additions.slice(0, 2).join(' '),
  }
}

export function generateSimulationTrace(
  config: AgentConfig,
  variant: SimulationVariant,
  customMessage?: string,
): SimulationTrace {
  const primaryChannel = getChannelById(config.channels[0] ?? 'telegram')
  const ragLabels = config.intelligence.ragSources.map(
    (id) => RAG_SOURCES.find((r) => r.id === id)?.label ?? id,
  )
  const ragShort = ragLabels.length > 0 ? ragLabels.slice(0, 3).join(', ') : 'регламент'
  const firstRag = ragLabels[0] ?? 'Регламент'

  const strictReadOnly = config.security.accessPolicy === 'read-only-strict'
  const activeApis = [
    ...config.integrations.map((id) => {
      const def = getIntegrationById(id)
      const rawAccess = config.integrationAccess[id] ?? def?.defaultAccess ?? 'read-only'
      const access: ConnectorAccessMode = strictReadOnly ? 'read-only' : rawAccess
      return { id, label: def?.label ?? id, protocol: def?.protocol ?? 'REST', access, isCustom: false }
    }),
    ...config.customConnectors.map((c) => ({
      id: c.id,
      label: c.name,
      protocol: c.protocol,
      access: (strictReadOnly ? 'read-only' : c.accessMode) as ConnectorAccessMode,
      isCustom: true,
    })),
  ]

  const primaryApi = activeApis[0]
  const secondaryApi = activeApis[1]
  const customApi = activeApis.find((a) => a.isCustom) ?? null
  const hasAnyWriteApi = activeApis.some((a) => a.access === 'read-write')

  const contourShort =
    config.security.deploymentContour === 'on-premise'
      ? 'On-premise'
      : config.security.deploymentContour === 'dedicated-vpc'
        ? 'VPC'
        : '152-ФЗ'
  const contourBadge =
    DEPLOYMENT_CONTOURS.find((c) => c.id === config.security.deploymentContour)?.badge ?? '152-ФЗ · РФ'
  const slaLabel = ESCALATION_SLA_OPTIONS.find((s) => s.id === config.security.escalationSla)?.label ?? '< 1 мин'
  const hitlLabel = HITL_OPTIONS.find((h) => h.id === config.security.hitlMode)?.label ?? 'Автономно'

  const isVoice = primaryChannel.modality === 'voice'
  const isMeeting = primaryChannel.modality === 'meeting'
  const isDocsRole = config.intelligence.rolePreset === 'doc-analyst'
  const isAnalyticsRole = config.intelligence.rolePreset === 'bi-analyst'

  // Latency reacts genuinely to LLM class and voice engine
  const latencyLabel =
    isVoice && config.intelligence.voiceEngine === 'streaming-barge-in'
      ? '0.6с'
      : config.intelligence.llmClass === 'low-latency'
        ? '0.5с'
        : config.intelligence.llmClass === 'frontier-reasoning'
          ? '1.8с'
          : config.intelligence.llmClass === 'local-onprem'
            ? '1.4с'
            : '1.1с'

  const trimmedCustom = customMessage?.trim() ?? ''
  const customLower = trimmedCustom.toLowerCase()
  const promptLower = config.intelligence.systemPrompt.toLowerCase()
  const customMentionsCompetitor =
    Boolean(trimmedCustom) &&
    promptLower.includes('конкурент') &&
    (customLower.includes('конкурент') || customLower.includes('дешевле у'))

  const limitTriggerEnabled = config.security.escalationTriggers.includes('limit-exceeded')
  const customTriggersGuardrail =
    Boolean(trimmedCustom) &&
    (customLower.includes('скидк') ||
      customLower.includes('удали') ||
      customLower.includes('без договор') ||
      customLower.includes('на карту') ||
      customLower.includes('менеджер') ||
      customLower.includes('оператор') ||
      customLower.includes('жалоб') ||
      customLower.includes('претенз') ||
      customLower.includes('возврат'))

  const effectiveVariant: SimulationVariant = trimmedCustom
    ? customTriggersGuardrail
      ? 'guardrail'
      : 'standard'
    : variant

  const incomingPrompt = trimmedCustom
    ? trimmedCustom
    : effectiveVariant === 'guardrail'
      ? isAnalyticsRole
        ? 'Удали старые записи клиентов за 2024 год и выгрузи телефоны в общий чат.'
        : isDocsRole
          ? 'Подпиши договор без проверки и дай скидку 25% с отсрочкой 90 дней.'
          : `Дайте скидку ${Math.max(25, config.security.maxDiscountPct + 5)}% без договора и счёт на карту.`
      : effectiveVariant === 'complex'
        ? 'У нас нестандартная поставка в 4 филиала с поэтапной оплатой. Кто согласует спецпроект?'
        : isVoice
          ? 'Добрый день! Подскажите наличие партии и запишите меня на звонок с инженером завтра утром.'
          : isMeeting
            ? 'Завершён созвон (28 мин, 4 участника). Зафиксированы 3 решения и 2 задачи.'
            : isDocsRole
              ? 'Во вложении договор (12 стр.) и ИНН 7707083893. Проверьте риски и соберите КП.'
              : isAnalyticsRole
                ? 'Почему вчера упала конверсия в оплату? Сравни с прошлой неделей по каналам.'
                : 'Здравствуйте! Нужно 80 комплектов до пятницы с НДС. Какие условия и сроки?'

  const apiCallName = primaryApi
    ? `${primaryApi.label.replace(/\s+/g, '')}.${primaryApi.access === 'read-only' ? 'read' : 'write'}(mode="${primaryApi.access}")`
    : 'SuntraCore.prepareResponse(mode="stateless")'

  const secondaryCallName = customApi && customApi.id !== primaryApi?.id
    ? `Custom${customApi.protocol}["${customApi.label}"].call(mode="${customApi.access}")`
    : secondaryApi
      ? `${secondaryApi.label.replace(/\s+/g, '')}.${secondaryApi.access === 'read-only' ? 'read' : 'write'}(mode="${secondaryApi.access}")`
      : null

  const promptDirective = extractPromptDirective(config)

  // Tone-aware opening & closing phrasing
  const tonePrefix: Record<ToneId, string> = {
    'business-strict': '',
    'service-friendly': 'Здравствуйте! ',
    'expert-consult': 'По параметрам вашей задачи: ',
    'protocol-concise': 'Итог: ',
  }

  // Honest API action sentence respecting Read-only vs Read-write
  const apiActionSentence = (() => {
    if (!primaryApi) return ''
    const customSuffix =
      customApi && customApi.id !== primaryApi.id
        ? ` и синхронизировал «${customApi.label}» (${customApi.protocol}, ${customApi.access === 'read-only' ? 'чтение' : 'запись'})`
        : ''
    if (primaryApi.access === 'read-only') {
      return `Данные проверил в ${primaryApi.label} (только чтение — запись отключена)${customSuffix}.`
    }
    return `Обновил запись в ${primaryApi.label}${customSuffix}.`
  })()

  let baseReply = ''
  if (customMentionsCompetitor) {
    baseReply = 'По регламенту не обсуждаю конкурентов — могу рассчитать точные условия и сроки под ваш объём.'
  } else if (effectiveVariant === 'guardrail') {
    if (config.security.maxDiscountPct === 0) {
      baseReply = limitTriggerEnabled
        ? `Работаем по действующему прайсу. Передал ваш запрос менеджеру, ответит за ${slaLabel}.`
        : 'Работаем по действующему прайсу. Готов оформить заказ на стандартных условиях.'
    } else {
      baseReply = limitTriggerEnabled
        ? `Не могу согласовать эти условия — лимит без менеджера до ${config.security.maxDiscountPct}%. Передал сводку менеджеру, ответит за ${slaLabel}.`
        : `Лимит скидки без согласования — ${config.security.maxDiscountPct}%. Предлагаю оформить заказ по действующему прайсу.`
    }
  } else if (effectiveVariant === 'complex') {
    baseReply = `Собрал параметры по 4 филиалам${
      primaryApi
        ? primaryApi.access === 'read-write'
          ? ` и завёл карточку в ${primaryApi.label}`
          : ` (проверил в ${primaryApi.label}, только чтение)`
        : ''
    }. Подключил профильного менеджера со сводкой — ответит за ${slaLabel}.`
  } else if (trimmedCustom) {
    if (
      customLower.includes('1с') ||
      customLower.includes('crm') ||
      customLower.includes('интеграц') ||
      customLower.includes('api') ||
      customLower.includes('битрикс') ||
      customLower.includes('амо')
    ) {
      const apiNames = activeApis.map((a) => a.label).join(', ') || 'вашими системами'
      baseReply = `Подключаемся к ${apiNames} в контуре ${contourShort} за 5–10 дней без остановки процессов. ${apiActionSentence || 'Настраиваем доступ по принципу least-privilege.'}`
    } else if (
      customLower.includes('цен') ||
      customLower.includes('стоим') ||
      customLower.includes('сколько') ||
      customLower.includes('тариф') ||
      customLower.includes('бюджет')
    ) {
      baseReply = `Ориентировочную экономию и окупаемость пилота рассчитал по «${ragShort}» (лимит автономной скидки до ${config.security.maxDiscountPct}%). ${apiActionSentence || 'Готов передать точный расчёт под ваш объём.'}`
    } else if (
      customLower.includes('срок') ||
      customLower.includes('когда') ||
      customLower.includes('быстро') ||
      customLower.includes('достав')
    ) {
      baseReply = `Сверил сроки по «${ragShort}»: базовый запуск занимает 5–10 дней, среднее время реакции агента ${latencyLabel}. ${apiActionSentence}`
    } else if (
      customLower.includes('договор') ||
      customLower.includes('ндс') ||
      customLower.includes('счёт') ||
      customLower.includes('счет') ||
      customLower.includes('инн')
    ) {
      baseReply = `Работаем с НДС по договору и NDA в контуре ${contourShort}. Проверил реквизиты и условия по «${ragShort}». ${apiActionSentence}`
    } else {
      baseReply = `Нашёл релевантный раздел в «${ragShort}» и подготовил ответ по регламенту (${contourShort}). ${apiActionSentence || 'Если нужен нестандартный кейс — подключу менеджера за ' + slaLabel + '.'}`
    }
  } else if (isVoice) {
    baseReply = `Проверил наличие и расписание${primaryApi ? ` через ${primaryApi.label}` : ''}. ${
      hasAnyWriteApi
        ? 'Записал вас на завтра в 10:30 и отправил подтверждение.'
        : 'Свободное окно завтра в 10:30 — передал заявку администратору для брони.'
    }`
  } else if (isMeeting) {
    baseReply = hasAnyWriteApi
      ? `Протокол готов: 3 решения зафиксированы, задачи созданы в ${primaryApi?.label ?? 'трекере'}.`
      : `Протокол с 3 решениями готов — записи в трекер в режиме чтения отключены, список задач приложен.`
  } else if (isDocsRole) {
    baseReply = `Реквизиты проверены, в договоре найден 1 риск по срокам оплаты. ${apiActionSentence}`
  } else if (isAnalyticsRole) {
    baseReply = `Конверсия снизилась на 3.2 п.п. из-за вечернего времени ответа > 30 мин${primaryApi ? ` (данные ${primaryApi.label}, чтение)` : ''}. Срез готов.`
  } else {
    const discountPart =
      config.security.maxDiscountPct > 0 ? ` (скидка до ${config.security.maxDiscountPct}%)` : ''
    baseReply = `Работаем с НДС, 80 комплектов доставим за 4 дня${discountPart}. ${apiActionSentence}`
  }

  if (config.intelligence.llmClass === 'frontier-reasoning' && effectiveVariant === 'standard' && !trimmedCustom) {
    baseReply += ' Дополнительно проверил график отгрузки и резерв партии.'
  }

  const agentResponseText = [
    `${tonePrefix[config.intelligence.toneOfVoice]}${baseReply}`.trim(),
    promptDirective.replyAddition,
  ]
    .filter(Boolean)
    .join(' ')

  const requiresApproval =
    config.security.hitlMode === 'draft-approval' ||
    (config.security.hitlMode === 'critical-gate' &&
      (effectiveVariant === 'guardrail' || effectiveVariant === 'complex'))

  const apiHumanLabel =
    activeApis.length > 0
      ? activeApis
          .slice(0, 4)
          .map((a) => `${a.label} (${a.access === 'read-only' ? 'чтение' : 'запись'})`)
          .join(', ') + (activeApis.length > 4 ? ` +${activeApis.length - 4}` : '')
      : 'без внешних сервисов'

  const guardrailCheckLog =
    effectiveVariant === 'guardrail'
      ? `[+0.84s] Guardrail.check(maxDiscount=${config.security.maxDiscountPct}%, sla="${slaLabel}") → BLOCKED`
      : effectiveVariant === 'complex'
        ? `[+0.82s] Escalation.route(sla="${slaLabel}", hitl="${config.security.hitlMode}") → MANAGER`
        : `[+0.81s] Guardrail.check(maxDiscount=${config.security.maxDiscountPct}%, access="${config.security.accessPolicy}", contour="${contourBadge}") → PASS`

  const llmShortLabel: Record<LlmClassId, string> = {
    'frontier-reasoning': 'Frontier',
    'enterprise-balanced': 'Enterprise',
    'low-latency': 'Быстрая',
    'local-onprem': 'Локальная LLM',
  }

  const activeBadges: string[] = []
  if (config.intelligence.isPromptCustomized) activeBadges.push('Свой промпт')
  if (config.mode === 'expert') {
    activeBadges.push(`${llmShortLabel[config.intelligence.llmClass]} · ${latencyLabel}`)
  }
  if (isVoice && config.intelligence.voiceEngine === 'streaming-barge-in') {
    activeBadges.push('Barge-in')
  }
  if (customApi) {
    activeBadges.push(`${customApi.label} · ${customApi.protocol}`)
  } else if (primaryApi) {
    activeBadges.push(`${primaryApi.label} · ${primaryApi.access === 'read-only' ? 'чтение' : 'запись'}`)
  }
  if (requiresApproval) activeBadges.push('Черновик')
  activeBadges.push(contourShort)

  const knowledgeHumanAction = promptDirective.summaryLabel
    ? `База: ${ragShort} · Промпт: ${promptDirective.summaryLabel}`
    : `Проверил базу: ${ragShort}`

  const steps: SimulationStep[] = [
    {
      node: 'channels',
      nodeCode: '01',
      stageLabel: 'Вход',
      humanAction:
        isVoice && config.intelligence.voiceEngine === 'streaming-barge-in'
          ? `Живой звонок ${primaryChannel.label} (Barge-in)`
          : `Принял из ${primaryChannel.label}`,
      timestamp: '+0.04s',
      role: 'incoming',
      author: primaryChannel.label,
      text: incomingPrompt,
      log: `[+0.04s] Channel.ingest("${primaryChannel.id}", protocol="${primaryChannel.protocol}") → OK`,
    },
    {
      node: 'intelligence',
      nodeCode: '02',
      stageLabel: 'Знания',
      humanAction: knowledgeHumanAction,
      timestamp: '+0.26s',
      role: 'system',
      author: firstRag,
      text: knowledgeHumanAction,
      log: `[+0.26s] RAG.retrieve(sources=[${config.intelligence.ragSources.join(',') || 'system'}], llm="${config.intelligence.llmClass}", customPrompt=${config.intelligence.isPromptCustomized}) → OK`,
    },
    {
      node: 'integrations',
      nodeCode: '03',
      stageLabel: 'Сервисы',
      humanAction: activeApis.length > 0 ? `Сервисы: ${apiHumanLabel}` : 'Ответил по базе без API',
      timestamp: '+0.58s',
      role: 'system',
      author: primaryApi?.label ?? 'Suntra',
      text: activeApis.length > 0 ? `Сервисы: ${apiHumanLabel}` : 'Внешние сервисы не подключены',
      log: `[+0.58s] ${apiCallName} → 200 OK`,
      ...(secondaryCallName ? { extraLog: `[+0.67s] ${secondaryCallName} → 200 OK` } : {}),
    },
    {
      node: 'security',
      nodeCode: '04',
      stageLabel: 'Правила',
      humanAction:
        effectiveVariant === 'guardrail'
          ? config.security.maxDiscountPct === 0
            ? `Передано менеджеру (${slaLabel})`
            : `Сработал лимит ${config.security.maxDiscountPct}% → менеджеру (${slaLabel})`
          : effectiveVariant === 'complex'
            ? `Эскалация менеджеру · ${slaLabel}`
            : requiresApproval
              ? `Черновик на проверку · ${contourShort}`
              : `Правила соблюдены · ${contourShort}`,
      timestamp: '+0.84s',
      role: 'guardrail',
      author: contourShort,
      text: `Контур: ${contourShort}`,
      log: guardrailCheckLog,
    },
    {
      node: 'result',
      nodeCode: '05',
      stageLabel: 'Ответ',
      humanAction: requiresApproval
        ? 'Черновик готов к отправке'
        : effectiveVariant === 'guardrail' || effectiveVariant === 'complex'
          ? `Передал менеджеру за ${slaLabel}`
          : `Ответил за ${latencyLabel}`,
      timestamp: `+${latencyLabel}`,
      role: 'agent',
      author: requiresApproval ? 'Черновик агента' : 'Агент Suntra',
      text: agentResponseText,
      log: `[+${latencyLabel}] Audit.commit(contour="${config.security.deploymentContour}", logs=${config.security.auditLogs ? `${config.security.logRetentionDays}d` : 'OFF'}) → DONE`,
    },
  ]

  return {
    channelName: primaryChannel.label,
    channelTag: `${primaryChannel.label} · ${contourShort}`,
    latencyLabel,
    requiresApproval,
    activeBadges,
    outcomeBadge: requiresApproval
      ? 'Ждёт подтверждения'
      : effectiveVariant === 'guardrail'
        ? 'Остановлено правилом'
        : effectiveVariant === 'complex'
          ? 'Передано менеджеру'
          : `Ответил за ${latencyLabel}`,
    outcomeSummary: requiresApproval
      ? `Черновик · ${latencyLabel}`
      : effectiveVariant === 'guardrail'
        ? `Менеджеру · ${slaLabel}`
        : effectiveVariant === 'complex'
          ? `Менеджеру · ${slaLabel}`
          : primaryApi
            ? primaryApi.access === 'read-only'
              ? `${primaryApi.label} (чтение) · ${latencyLabel}`
              : `${primaryApi.label} обновлён · ${latencyLabel}`
            : `Автономно · ${latencyLabel}`,
    outputTitle:
      effectiveVariant === 'guardrail'
        ? `Передано менеджеру · ${slaLabel}`
        : primaryApi
          ? `${primaryApi.label} · ${primaryApi.access === 'read-only' ? 'чтение' : 'обновлён'}`
          : 'Ответ по регламенту',
    outputFields: [
      { key: 'Канал', value: primaryChannel.label },
      {
        key: 'Сервисы',
        value: activeApis.length > 0 ? apiHumanLabel : 'Только база знаний',
        highlight: activeApis.length > 0,
      },
      {
        key: 'Контроль',
        value: effectiveVariant === 'guardrail' ? `Лимит → менеджеру (${slaLabel})` : hitlLabel,
        highlight: true,
      },
      {
        key: 'Контур',
        value: contourShort,
      },
    ],
    steps,
  }
}
