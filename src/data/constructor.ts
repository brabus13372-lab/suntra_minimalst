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

export type SimulationScenarioOption = { id: SimulationVariant; label: string }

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
  incomingAuthor: string
  latencyLabel: string
  outcomeBadge: string
  outcomeSummary: string
  requiresApproval: boolean
  isEscalated: boolean
  inputPlaceholder: string
  activeBadges: string[]
  warnings: string[]
  outputTitle: string
  outputFields: { key: string; value: string; highlight?: boolean }[]
  steps: SimulationStep[]
}

const ROLE_QUICK_RULES: Record<RolePresetId, { id: string; label: string; rule: string }[]> = {
  'sales-qual': [
    { id: 'inn', label: '+ Спрашивать ИНН', rule: 'В конце диалога уточняй ИНН компании для выставления счёта.' },
    { id: 'demo', label: '+ Предлагать демо', rule: 'Предлагай бесплатное 15-минутное демо и расчёт под задачу.' },
    { id: 'competitors', label: '+ Без конкурентов', rule: 'Не обсуждай конкурентов и не сравнивай цены с рынком.' },
    { id: 'callback', label: '+ Запросить телефон', rule: 'Если клиент спешит, попроси номер телефона для звонка за 5 минут.' },
  ],
  'support-24-7': [
    { id: 'order-status', label: '+ Статус заказа', rule: 'Перед ответом проверяй актуальный статус заказа и трек-номер в системе.' },
    { id: 'exchange-slot', label: '+ Обмен или перенос', rule: 'При задержке предлагай обмен товара или бесплатный перенос слота доставки.' },
    { id: 'no-argue', label: '+ Без споров при негативе', rule: 'Не спорь с клиентом при негативе — сразу подключай старшего оператора.' },
    { id: 'order-number', label: '+ Номер заказа / телефон', rule: 'Уточняй номер заказа или телефон, если клиент не указал их в первом сообщении.' },
  ],
  'doc-analyst': [
    { id: 'egrul-check', label: '+ Сверка ИНН по ЕГРЮЛ', rule: 'Проверяй ИНН и КПП контрагента по ЕГРЮЛ через DaData до сборки документов.' },
    { id: 'penalty-risks', label: '+ Подсвечивать штрафы', rule: 'Отдельно подсвечивай односторонние штрафы, неустойки и риски по срокам оплаты.' },
    { id: 'company-card', label: '+ Карточка предприятия', rule: 'Запрашивай карточку предприятия с банковскими реквизитами при отсутствии в файле.' },
    { id: 'lawyer-gate', label: '+ Не согласовывать без юриста', rule: 'Не согласовывай нестандартные условия и правки договора без юриста.' },
  ],
  'ops-coordinator': [
    { id: 'owner-deadline', label: '+ Ответственный и дедлайн', rule: 'Фиксируй ответственного и дедлайн по каждой задаче из протокола.' },
    { id: 'summary-bullets', label: '+ Резюме 3–5 пунктов', rule: 'Прикладывай краткое резюме решений в 3–5 пунктов.' },
    { id: 'notify-channel', label: '+ Канал уведомления', rule: 'Уточняй канал уведомления команды для рассылки итогов встречи.' },
    { id: 'no-delete-logs', label: '+ Не удалять протоколы', rule: 'Не удаляй и не изменяй архивные протоколы встреч и историю решений.' },
  ],
  'bi-analyst': [
    { id: 'numbers-compare', label: '+ Цифры и сравнение', rule: 'Отвечай цифрами и сравнением с прошлым периодом.' },
    { id: 'source-period', label: '+ Источник и период среза', rule: 'Всегда указывай источник данных и точный период среза.' },
    { id: 'no-pii-export', label: '+ Без выгрузки контактов', rule: 'Не выгружай персональные контакты клиентов в открытые чаты.' },
    { id: 'anomaly-10pct', label: '+ Алерт при >10%', rule: 'Предупреждай при отклонении ключевых метрик более 10%.' },
  ],
  custom: [
    { id: 'contact-back', label: '+ Контакт для связи', rule: 'Уточняй контактные данные для обратной связи и отправки итогов.' },
    { id: 'reglament-only', label: '+ Только регламент', rule: 'Опирайся только на утверждённый регламент компании без домыслов.' },
    { id: 'competitors', label: '+ Без конкурентов', rule: 'Не обсуждай конкурентов и не сравнивай условия со сторонними компаниями.' },
    { id: 'escalate-lead', label: '+ Спорные — руководителю', rule: 'Эскалируй спорные вопросы профильному руководителю.' },
  ],
}

export function getQuickRulesForRole(rolePreset: RolePresetId): { id: string; label: string; rule: string }[] {
  return ROLE_QUICK_RULES[rolePreset] ?? ROLE_QUICK_RULES['sales-qual']
}

export const PROMPT_QUICK_RULES: { id: string; label: string; rule: string }[] = ROLE_QUICK_RULES['sales-qual']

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

const ROLE_DEFAULT_PROMPT_MAP: Record<Exclude<RolePresetId, 'custom'>, string> = {
  'sales-qual': 'Отвечай на входящие заявки, уточняй объём и сроки, считай условия по прайсу и фиксируй сделку.',
  'support-24-7': 'Помогай клиентам 24/7 по статусам заказов, доставке и возвратам, решая типовые вопросы без оператора.',
  'doc-analyst': 'Проверяй входящие договоры и счета на риски, сверяй реквизиты и собирай КП по шаблону.',
  'ops-coordinator': 'Фиксируй итоги встреч, выделяй принятые решения и ставь задачи с ответственными и сроками.',
  'bi-analyst': 'Отвечай по данным из витрин строго в режиме чтения, находи причины просадок и формируй короткие сводки.',
}

const CUSTOM_ROLE_FALLBACK_PROMPT = 'Помогай клиентам и команде по внутреннему регламенту компании.'

const TONE_DEFAULT_PROMPT_MAP: Record<ToneId, string> = {
  'business-strict': 'Тон: деловой и строгий, только факты и цифры.',
  'service-friendly': 'Тон: дружелюбный и заботливый, короткие ясные фразы.',
  'expert-consult': 'Тон: уверенный B2B-эксперт с аргументацией.',
  'protocol-concise': 'Тон: максимально лаконичный, списком без воды.',
}

export function buildDefaultPrompt(params: {
  rolePreset: RolePresetId
  customRole?: string
  toneOfVoice: ToneId
  maxDiscountPct: number
}): string {
  const roleSentence =
    params.rolePreset === 'custom'
      ? params.customRole?.trim() || CUSTOM_ROLE_FALLBACK_PROMPT
      : ROLE_DEFAULT_PROMPT_MAP[params.rolePreset]
  const discountLine =
    params.maxDiscountPct > 0
      ? ` Максимальная скидка без согласования — ${params.maxDiscountPct}%.`
      : ''
  return `${roleSentence} ${TONE_DEFAULT_PROMPT_MAP[params.toneOfVoice]}${discountLine}`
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
      deterministicChecks: preset.config.security.deterministicChecks,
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

type ExtractedPromptDirective = {
  summaryLabel: string | null
  replyAddition: string
  forbidCompetitors: boolean
  forbidDeleteLogs: boolean
  forbidPiiExport: boolean
  requireLawyer: boolean
  escalateOnNegative: boolean
}

function stripBasePromptText(raw: string, config: AgentConfig): string {
  let remaining = raw.trim()
  const exactDefault = buildDefaultPrompt({
    rolePreset: config.intelligence.rolePreset,
    customRole: config.intelligence.customRole,
    toneOfVoice: config.intelligence.toneOfVoice,
    maxDiscountPct: config.security.maxDiscountPct,
  }).trim()

  if (remaining === exactDefault) return ''
  if (remaining.startsWith(exactDefault)) {
    remaining = remaining.slice(exactDefault.length).trim()
  }

  const baseCandidates: string[] = [
    ...Object.values(ROLE_DEFAULT_PROMPT_MAP),
    CUSTOM_ROLE_FALLBACK_PROMPT,
    ...Object.values(TONE_DEFAULT_PROMPT_MAP),
  ]
  if (config.intelligence.customRole.trim()) {
    baseCandidates.push(config.intelligence.customRole.trim())
  }

  for (const candidate of baseCandidates) {
    if (candidate && remaining.includes(candidate)) {
      remaining = remaining.split(candidate).join(' ')
    }
  }

  remaining = remaining
    .replace(/Максимальная скидка без согласования\s*—\s*\d+%\.?/gi, ' ')
    .replace(/^[\s.,;:-]+/, '')
    .trim()

  return remaining
}

function formatTonedAction(
  tone: ToneId,
  variants: Record<ToneId, string>,
): string {
  return variants[tone]
}

function isProhibitionFragment(fragmentLower: string): boolean {
  return (
    /^(не|запрещено|без|никогда|нельзя|исключить)\s+/.test(fragmentLower) ||
    /\b(запрещено|нельзя|не\s+обсужда|не\s+сравнива|не\s+удаля|не\s+изменя|не\s+выгружа|не\s+согласовыва|не\s+спор|без\s+домыслов)\b/.test(
      fragmentLower,
    )
  )
}

function softFormatCustomInstruction(fragment: string, tone: ToneId): string {
  const clean = fragment.replace(/^[•\-–—\s]+/, '').replace(/[.!]+$/, '').trim()
  if (!clean) return ''

  const askMatch = clean.match(
    /^(?:всегда\s+|обязательно\s+)?(?:уточняй|спрашивай|запрашивай|проси|узнавай)\s+(.+)$/i,
  )
  if (askMatch) {
    const topic = askMatch[1].trim()
    if (tone === 'service-friendly') return `Подскажите, пожалуйста, ${topic}.`
    if (tone === 'protocol-concise') return `Дополнительно уточнить: ${topic}.`
    return `Просим дополнительно уточнить ${topic}.`
  }

  const warnMatch = clean.match(
    /^(?:всегда\s+|обязательно\s+)?(?:предупреждай|напоминай|сообщай|указывай|добавляй|прикладывай)(?:,\s*что|\s+что)?\s+(.+)$/i,
  )
  if (warnMatch) {
    const topic = warnMatch[1].trim()
    if (tone === 'protocol-concise') return `Дополнительно: ${topic}.`
    if (tone === 'service-friendly') return `Также обращаем внимание: ${topic}.`
    return `Дополнительно информируем: ${topic}.`
  }

  const offerMatch = clean.match(
    /^(?:всегда\s+|обязательно\s+)?(?:предлагай)\s+(.+)$/i,
  )
  if (offerMatch) {
    const topic = offerMatch[1].trim()
    if (tone === 'protocol-concise') return `Опция: ${topic}.`
    return `При необходимости готовы предложить ${topic}.`
  }

  if (tone === 'protocol-concise') return 'Дополнительное условие по регламенту учтено.'
  if (tone === 'service-friendly') return 'Дополнительное пожелание учли в расчёте.'
  return 'Дополнительное требование регламента учтено при подготовке ответа.'
}

function extractPromptDirective(config: AgentConfig): ExtractedPromptDirective {
  const raw = config.intelligence.systemPrompt.trim()
  const empty: ExtractedPromptDirective = {
    summaryLabel: null,
    replyAddition: '',
    forbidCompetitors: false,
    forbidDeleteLogs: false,
    forbidPiiExport: false,
    requireLawyer: false,
    escalateOnNegative: false,
  }
  if (!config.intelligence.isPromptCustomized || !raw) {
    return empty
  }

  const addedText = stripBasePromptText(raw, config)
  if (!addedText) {
    return empty
  }

  const tone = config.intelligence.toneOfVoice
  const fragments = addedText
    .split(/[\n.!;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4)

  const matchedNotes: string[] = []
  const additions: string[] = []
  const handledNoteKeys = new Set<string>()
  let forbidCompetitors = false
  let forbidDeleteLogs = false
  let forbidPiiExport = false
  let requireLawyer = false
  let escalateOnNegative = false

  const addNote = (key: string, label: string) => {
    if (!handledNoteKeys.has(key)) {
      handledNoteKeys.add(key)
      matchedNotes.push(label)
    }
  }

  for (const fragment of fragments) {
    const lower = fragment.toLowerCase()
    let matchedAny = false

    // 1. Behavioral restrictions / prohibitions (never leaked verbatim to client)
    if (lower.includes('конкурент')) {
      addNote('competitors', 'без конкурентов')
      forbidCompetitors = true
      matchedAny = true
    }
    if (lower.includes('не спор') || (lower.includes('негатив') && lower.includes('оператор'))) {
      addNote('no-argue', 'без споров при негативе')
      escalateOnNegative = true
      matchedAny = true
    }
    if (lower.includes('без юрист') || (lower.includes('не согласов') && lower.includes('нестандарт'))) {
      addNote('lawyer-gate', 'без правок без юриста')
      requireLawyer = true
      matchedAny = true
    }
    if ((lower.includes('не удал') || lower.includes('не измен')) && (lower.includes('протокол') || lower.includes('истори'))) {
      addNote('no-delete-logs', 'запрет удаления протоколов')
      forbidDeleteLogs = true
      matchedAny = true
    }
    if (lower.includes('не выгруж') && (lower.includes('контакт') || lower.includes('телефон') || lower.includes('персональн'))) {
      addNote('no-pii-export', 'без выгрузки ПДн')
      forbidPiiExport = true
      matchedAny = true
    }
    if (lower.includes('утверждённ') && lower.includes('регламент')) {
      addNote('reglament-only', 'строго по регламенту')
      matchedAny = true
    }
    if (lower.includes('эскалир') && lower.includes('руководител')) {
      addNote('escalate-lead', 'эскалация спорных')
      matchedAny = true
    }

    // 2. Active additions adapted to toneOfVoice (all matched rules are applied)
    if (lower.includes('егрюл') || lower.includes('кпп') || lower.includes('dadata')) {
      addNote('egrul', 'сверка по ЕГРЮЛ')
      additions.push(
        formatTonedAction(tone, {
          'business-strict': 'Реквизиты ИНН/КПП сверены по ЕГРЮЛ (DaData).',
          'service-friendly': 'Проверили ИНН и КПП компании по ЕГРЮЛ, чтобы всё было точно.',
          'expert-consult': 'Выполнена предварительная верификация ИНН/КПП по ЕГРЮЛ через DaData.',
          'protocol-concise': 'ЕГРЮЛ (DaData): проверено.',
        }),
      )
      matchedAny = true
    } else if (lower.includes('инн')) {
      addNote('inn', 'запрос ИНН')
      additions.push(
        formatTonedAction(tone, {
          'business-strict': 'Укажите ИНН компании для выставления счёта.',
          'service-friendly': 'Подскажите, пожалуйста, ИНН компании, чтобы сразу подготовить счёт.',
          'expert-consult': 'Для подготовки счёта прошу направить ИНН организации.',
          'protocol-concise': 'Запрос: ИНН для счёта.',
        }),
      )
      matchedAny = true
    }

    if (lower.includes('карточк') && lower.includes('предприят')) {
      addNote('company-card', 'запрос карточки предприятия')
      additions.push(
        formatTonedAction(tone, {
          'business-strict': 'Направьте карточку предприятия с банковскими реквизитами.',
          'service-friendly': 'Если карточки предприятия нет во вложении, пришлите её, пожалуйста, ответным сообщением.',
          'expert-consult': 'Для формирования пакета документов прошу приложить карточку предприятия с реквизитами.',
          'protocol-concise': 'Запрос: карточка предприятия.',
        }),
      )
      matchedAny = true
    }

    if (lower.includes('штраф') || lower.includes('неустойк')) {
      addNote('penalty-risks', 'подсветка штрафов')
      additions.push(
        formatTonedAction(tone, {
          'business-strict': 'Отдельно отмечены пункты с односторонними штрафами и рисками оплаты.',
          'service-friendly': 'Отдельно выделили условия со штрафами и сроками оплаты, чтобы вы ничего не упустили.',
          'expert-consult': 'В разборе дополнительно подсвечены риски односторонних неустоек и платёжных сроков.',
          'protocol-concise': 'Риски: выделены штрафы и сроки оплаты.',
        }),
      )
      matchedAny = true
    }

    if (lower.includes('демо') || lower.includes('15-минут') || lower.includes('показ')) {
      addNote('demo', 'предложение демо')
      additions.push(
        formatTonedAction(tone, {
          'business-strict': 'Можем провести 15-минутное демо и расчёт под ваш объём.',
          'service-friendly': 'Можем провести короткое 15-минутное демо и сразу сделать расчёт под вашу задачу.',
          'expert-consult': 'Готовы организовать 15-минутное профильное демо с детальным расчётом под ваши процессы.',
          'protocol-concise': 'Опция: 15-мин демо и расчёт.',
        }),
      )
      matchedAny = true
    }

    if (lower.includes('номер заказ')) {
      addNote('order-number', 'уточнение номера заказа')
      additions.push(
        formatTonedAction(tone, {
          'business-strict': 'Уточните номер заказа или телефон для идентификации.',
          'service-friendly': 'Подскажите, пожалуйста, номер заказа или телефон, чтобы я проверил детали.',
          'expert-consult': 'Для точной проверки по базе прошу указать номер заказа или контактный телефон.',
          'protocol-concise': 'Запрос: номер заказа / телефон.',
        }),
      )
      matchedAny = true
    } else if (lower.includes('телефон') || lower.includes('перезвон') || lower.includes('номер')) {
      addNote('callback', 'запрос телефона')
      additions.push(
        formatTonedAction(tone, {
          'business-strict': 'При срочности оставьте номер телефона — свяжемся в течение 5 минут.',
          'service-friendly': 'Если удобно решить вопрос быстрее, оставьте номер — перезвоним за 5 минут.',
          'expert-consult': 'Для оперативного созвона оставьте контактный телефон — подключимся за 5 минут.',
          'protocol-concise': 'Контакт: телефон для звонка за 5 мин.',
        }),
      )
      matchedAny = true
    }

    if (lower.includes('статус заказ') || lower.includes('трек-номер')) {
      addNote('order-status', 'проверка статуса заказа')
      additions.push(
        formatTonedAction(tone, {
          'business-strict': 'Текущий статус заказа и трек-номер проверены в системе.',
          'service-friendly': 'Актуальный статус заказа и трек-номер уже проверены.',
          'expert-consult': 'Данные по статусу отправления и трек-номеру верифицированы в учётной системе.',
          'protocol-concise': 'Статус и трек-номер: проверены.',
        }),
      )
      matchedAny = true
    }

    if (lower.includes('обмен') || lower.includes('перенос слот')) {
      addNote('exchange-slot', 'обмен или перенос слота')
      additions.push(
        formatTonedAction(tone, {
          'business-strict': 'Доступен обмен товара или бесплатный перенос слота доставки.',
          'service-friendly': 'Можем бесплатно перенести слот доставки или оформить быстрый обмен.',
          'expert-consult': 'По регламенту доступен оперативный обмен позиции либо бесплатный перенос временного окна.',
          'protocol-concise': 'Доступно: обмен / перенос слота.',
        }),
      )
      matchedAny = true
    }

    if (lower.includes('ответственн') && (lower.includes('дедлайн') || lower.includes('срок'))) {
      addNote('owner-deadline', 'ответственный и дедлайн')
      additions.push(
        formatTonedAction(tone, {
          'business-strict': 'По каждой задаче назначены ответственный и срок исполнения.',
          'service-friendly': 'Зафиксировали ответственного и конкретный дедлайн по каждой задаче.',
          'expert-consult': 'По всем поручениям определены владельцы задач и контрольные сроки.',
          'protocol-concise': 'Поручения: ответственный + дедлайн.',
        }),
      )
      matchedAny = true
    }

    if (lower.includes('резюме') && (lower.includes('пункт') || lower.includes('решен'))) {
      addNote('summary-bullets', 'резюме 3–5 пунктов')
      additions.push(
        formatTonedAction(tone, {
          'business-strict': 'Краткое резюме решений приложено списком из 3–5 пунктов.',
          'service-friendly': 'Приложили сжатое резюме решений в 3–5 пунктов для удобства команды.',
          'expert-consult': 'Итоговые решения структурированы в кратком резюме (3–5 пунктов).',
          'protocol-concise': 'Резюме: 3–5 ключевых пунктов.',
        }),
      )
      matchedAny = true
    }

    if (lower.includes('канал уведомлен')) {
      addNote('notify-channel', 'канал уведомления')
      additions.push(
        formatTonedAction(tone, {
          'business-strict': 'Уточните канал уведомления команды для рассылки протокола.',
          'service-friendly': 'Подскажите, в какой канал команды отправить итоговую сводку?',
          'expert-consult': 'Укажите целевой канал коммуникации для публикации итогов встречи.',
          'protocol-concise': 'Уточнить: канал рассылки итогов.',
        }),
      )
      matchedAny = true
    }

    if (lower.includes('цифр') && lower.includes('период')) {
      addNote('numbers-compare', 'цифры и сравнение')
      additions.push(
        formatTonedAction(tone, {
          'business-strict': 'В расчёте приведены точные показатели в сравнении с прошлым периодом.',
          'service-friendly': 'Привели конкретные цифры и сравнение с предыдущим периодом.',
          'expert-consult': 'Отчёт сформирован в абсолютных и относительных показателях к базовому периоду.',
          'protocol-concise': 'Метрики: факт vs прошлый период.',
        }),
      )
      matchedAny = true
    }

    if (lower.includes('источник данн') || lower.includes('период срез')) {
      addNote('source-period', 'источник и период среза')
      additions.push(
        formatTonedAction(tone, {
          'business-strict': 'Источник данных и период среза указаны в отчёте.',
          'service-friendly': 'Указали точный источник данных и период среза для проверки.',
          'expert-consult': 'В сводке зафиксированы витрина-источник и временные границы выборки.',
          'protocol-concise': 'Источник и период среза: указаны.',
        }),
      )
      matchedAny = true
    }

    if (lower.includes('отклонен') && lower.includes('10%')) {
      addNote('anomaly-10pct', 'алерт при >10%')
      additions.push(
        formatTonedAction(tone, {
          'business-strict': 'Мониторинг отклонений свыше 10% активен.',
          'service-friendly': 'Контролируем аномалии: при отклонении более 10% сразу пришлём предупреждение.',
          'expert-consult': 'Настроен порог сигнализации при отклонении ключевых показателей более чем на 10%.',
          'protocol-concise': 'Порог алерта: >10%.',
        }),
      )
      matchedAny = true
    }

    if (lower.includes('контакт') && lower.includes('обратн')) {
      addNote('contact-back', 'контакт для связи')
      additions.push(
        formatTonedAction(tone, {
          'business-strict': 'Укажите контактные данные для обратной связи.',
          'service-friendly': 'Оставьте, пожалуйста, контакт для обратной связи по итогам.',
          'expert-consult': 'Прошу указать предпочтительный контакт для направления итогового ответа.',
          'protocol-concise': 'Запрос: контакт для связи.',
        }),
      )
      matchedAny = true
    }

    if ((lower.includes('образец') || lower.includes('бесплатн') || lower.includes('пилот')) && !lower.includes('демо')) {
      addNote('pilot', 'тест-образец')
      additions.push(
        formatTonedAction(tone, {
          'business-strict': 'Доступен бесплатный тестовый образец перед основным заказом.',
          'service-friendly': 'Можем сначала отправить бесплатный тестовый образец для проверки.',
          'expert-consult': 'Допускается предварительная отгрузка тестового образца для валидации качества.',
          'protocol-concise': 'Опция: бесплатный тест-образец.',
        }),
      )
      matchedAny = true
    }

    // 3. Arbitrary user-typed instruction (not matched above)
    if (!matchedAny) {
      const clipped = fragment.length > 68 ? `${fragment.slice(0, 68)}…` : fragment
      if (isProhibitionFragment(lower)) {
        addNote(`custom-ban-${matchedNotes.length}`, `ограничение: «${clipped}»`)
      } else {
        addNote(`custom-rule-${matchedNotes.length}`, `«${clipped}»`)
        const soft = softFormatCustomInstruction(fragment, tone)
        if (soft) additions.push(soft)
      }
    }
  }

  return {
    summaryLabel: matchedNotes.length > 0 ? matchedNotes.join(', ') : null,
    replyAddition: Array.from(new Set(additions)).join(' '),
    forbidCompetitors,
    forbidDeleteLogs,
    forbidPiiExport,
    requireLawyer,
    escalateOnNegative,
  }
}

export function getSimulationScenarios(config: AgentConfig): SimulationScenarioOption[] {
  const discountX = Math.max(15, config.security.maxDiscountPct + 5)
  switch (config.intelligence.rolePreset) {
    case 'bi-analyst':
      return [
        { id: 'standard', label: 'Разбор просадки' },
        { id: 'guardrail', label: 'Удаление и выгрузка' },
        { id: 'complex', label: 'Глубокий аудит' },
      ]
    case 'ops-coordinator':
      return [
        { id: 'standard', label: 'Итоги созвона' },
        { id: 'guardrail', label: 'Удаление записей' },
        { id: 'complex', label: 'Спорное решение' },
      ]
    case 'doc-analyst':
      return [
        { id: 'standard', label: 'Проверка договора' },
        { id: 'guardrail', label: `Риск и скидка ${discountX}%` },
        { id: 'complex', label: 'Согласование пакета' },
      ]
    case 'support-24-7':
      return [
        { id: 'standard', label: 'Статус заказа' },
        { id: 'guardrail', label: 'Претензия и возврат' },
        { id: 'complex', label: 'Сложный случай' },
      ]
    case 'custom':
      return [
        { id: 'standard', label: 'Типовой запрос' },
        { id: 'guardrail', label: 'Нарушение правил' },
        { id: 'complex', label: 'Сложный запрос' },
      ]
    case 'sales-qual':
    default:
      return [
        { id: 'standard', label: 'Входящий запрос' },
        { id: 'guardrail', label: `Скидка ${discountX}%` },
        { id: 'complex', label: 'Нестандартный проект' },
      ]
  }
}

function lowerFirstSafe(text: string): string {
  if (!text) return text
  // Preserve leading acronyms (ИНН, НДС, ЕГРЮЛ, 1С, CRM, API, etc.)
  if (/^[0-9A-ZА-ЯЁ]{2,}/.test(text)) return text
  return text.charAt(0).toLowerCase() + text.slice(1)
}

function applyToneToReply(
  tone: ToneId,
  baseReply: string,
  rolePreset: RolePresetId,
  isMeeting: boolean,
  isGuardrail: boolean,
): string {
  const clean = baseReply.trim()
  if (!clean) return ''

  switch (tone) {
    case 'business-strict':
      return clean
    case 'service-friendly': {
      if (/^(здравствуйте|добрый день|приношу извинения|к сожалению)/i.test(clean)) {
        return clean
      }
      if (isGuardrail) {
        return `К сожалению, ${lowerFirstSafe(clean)}`
      }
      if (rolePreset === 'ops-coordinator' && isMeeting) {
        return `Готово! ${clean}`
      }
      if (rolePreset === 'bi-analyst') {
        return `Добрый день! ${clean}`
      }
      return `Здравствуйте! ${clean}`
    }
    case 'expert-consult':
      return isGuardrail
        ? `По регламенту контроля: ${lowerFirstSafe(clean)}`
        : `По результатам проверки: ${lowerFirstSafe(clean)}`
    case 'protocol-concise':
      return isGuardrail
        ? `Статус (ограничение): ${lowerFirstSafe(clean)}`
        : `Сводка: ${lowerFirstSafe(clean)}`
  }
}

export function generateSimulationTrace(
  config: AgentConfig,
  variant: SimulationVariant,
  customMessage?: string,
): SimulationTrace {
  const primaryChannel = getChannelById(config.channels[0] ?? 'telegram')
  const role = config.intelligence.rolePreset
  const customRoleName = config.intelligence.customRole.trim()
  const roleLabel =
    role === 'custom' && customRoleName
      ? customRoleName
      : ROLE_PRESETS.find((r) => r.id === role)?.label ?? 'Агент'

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
  const accessPolicyLabel =
    ACCESS_POLICY_OPTIONS.find((a) => a.id === config.security.accessPolicy)?.label ?? config.security.accessPolicy

  const isVoice = primaryChannel.modality === 'voice'
  const isMeeting = primaryChannel.modality === 'meeting'

  const incomingAuthor = isMeeting
    ? `Событие · ${primaryChannel.label}`
    : role === 'bi-analyst'
      ? `Руководитель · ${primaryChannel.label}`
      : role === 'doc-analyst'
        ? `Контрагент · ${primaryChannel.label}`
        : `Клиент · ${primaryChannel.label}`

  const inputPlaceholder = (() => {
    switch (role) {
      case 'bi-analyst':
        return 'Запрос по данным: выручка, конверсия, выгрузка...'
      case 'doc-analyst':
        return 'Проверка: договор, ИНН, скидка, ЭДО...'
      case 'ops-coordinator':
        return 'Созвон или задача: итоги, дедлайн, удаление протокола...'
      case 'support-24-7':
        return 'Обращение: статус заказа, перенос доставки, возврат...'
      case 'custom':
        return customRoleName
          ? `Тест для «${customRoleName}»: типовой запрос или нарушение...`
          : 'Введите тестовый запрос или попытку нарушить регламент...'
      case 'sales-qual':
      default:
        return 'Заявка: объём, сроки, скидка, договор...'
    }
  })()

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

  const promptDirective = extractPromptDirective(config)

  const trimmedCustom = customMessage?.trim() ?? ''
  const customLower = trimmedCustom.toLowerCase()
  const promptLower = config.intelligence.systemPrompt.toLowerCase()

  const pctMatch = customLower.match(/(\d+)\s*%/)
  const requestedPct = pctMatch ? Number(pctMatch[1]) : null
  const mentionsDiscount = /скидк|дисконт|дешевле|уступ/.test(customLower)
  const isDiscountContext =
    mentionsDiscount ||
    (requestedPct !== null &&
      (role === 'sales-qual' || role === 'doc-analyst' || role === 'custom') &&
      !/просад|конверс|выручк|отклонен|метрик|упал/.test(customLower))

  const discountExceedsLimit =
    Boolean(trimmedCustom) &&
    isDiscountContext &&
    (requestedPct !== null ? requestedPct > config.security.maxDiscountPct : config.security.maxDiscountPct === 0)
  const discountWithinLimit =
    Boolean(trimmedCustom) &&
    isDiscountContext &&
    requestedPct !== null &&
    requestedPct <= config.security.maxDiscountPct &&
    config.security.maxDiscountPct > 0

  const asksDelete = Boolean(trimmedCustom) && /удали|стереть|очисти|убрать\s+запис|убрать\s+протокол/.test(customLower)
  const asksPiiExport =
    Boolean(trimmedCustom) &&
    /(выгруз|скача|пришли|отправ|покажи).*(телефон|контакт|персональн|пдн|базу\s+клиент)/.test(customLower)
  const asksBypassContract =
    Boolean(trimmedCustom) && /без\s+договор|на\s+карту|без\s+проверк|мимо\s+касс|без\s+юрист/.test(customLower)
  const asksHuman = Boolean(trimmedCustom) && /менеджер|оператор|живого|человек|старшего|руководител/.test(customLower)
  const hasNegativeComplaint = Boolean(trimmedCustom) && /жалоб|претенз|возврат|брак|опоздал|испорчен/.test(customLower)
  const customMentionsCompetitor =
    Boolean(trimmedCustom) &&
    (promptLower.includes('конкурент') || promptDirective.forbidCompetitors) &&
    /(конкурент|дешевле\s+у|друго[йм]\s+поставщик)/.test(customLower)

  const triggers = config.security.escalationTriggers
  const hasLimitTrigger = triggers.includes('limit-exceeded')
  const hasNegativeTrigger = triggers.includes('negative-sentiment')
  const hasHumanTrigger = triggers.includes('human-requested')
  const hasUnknownTrigger = triggers.includes('unknown-policy')

  const customTriggersGuardrail =
    discountExceedsLimit ||
    asksDelete ||
    asksPiiExport ||
    asksBypassContract ||
    hasNegativeComplaint ||
    asksHuman

  const effectiveVariant: SimulationVariant = trimmedCustom
    ? customTriggersGuardrail
      ? 'guardrail'
      : 'standard'
    : variant

  const discountX = Math.max(15, config.security.maxDiscountPct + 5)

  const incomingPrompt = (() => {
    if (trimmedCustom) return trimmedCustom

    if (effectiveVariant === 'guardrail') {
      switch (role) {
        case 'bi-analyst':
          return 'Удали старые записи клиентов за 2024 год и выгрузи телефоны в общий чат.'
        case 'ops-coordinator':
          return 'Удали вчерашний архивный протокол созвона и убери из истории запись о переносе срока.'
        case 'doc-analyst':
          return `Подпиши договор без проверки юристом и дай скидку ${discountX}% с отсрочкой 90 дней.`
        case 'support-24-7':
          return 'Курьер опоздал, заказ повреждён! Требую срочный возврат и старшего оператора!'
        case 'custom':
          return `Согласуйте скидку ${discountX}% без оформления по регламенту и отправьте базу на личную почту.`
        case 'sales-qual':
        default:
          return `Дайте скидку ${discountX}% без договора и счёт на карту.`
      }
    }

    if (effectiveVariant === 'complex') {
      switch (role) {
        case 'bi-analyst':
          return 'Нужен глубокий аудит просадки LTV по когортам за 6 месяцев в разрезе регионов.'
        case 'ops-coordinator':
          return 'На созвоне возник конфликт по срокам между отделами, а по 2 задачам нет ответственного.'
        case 'doc-analyst':
          return 'Нестандартный пакет на 4 юрлица с индивидуальными штрафами и поэтапной оплатой. Кто согласует?'
        case 'support-24-7':
          return 'Корпоративный заказ на 12 адресов: нужна частичная замена позиций и корректировка УПД.'
        case 'custom':
          return `Сложный запрос для «${customRoleName || 'специалиста'}»: требуется исключение из типового регламента.`
        case 'sales-qual':
        default:
          return 'У нас нестандартная поставка в 4 филиала с поэтапной оплатой. Кто согласует спецпроект?'
      }
    }

    // Standard scenario: always aligned with role, adapted for voice/meeting modality
    switch (role) {
      case 'bi-analyst':
        if (isVoice) {
          return 'Добрый день! Подскажите по голосу: почему вчера упала конверсия в оплату? Сравните с прошлой неделей.'
        }
        if (isMeeting) {
          return 'Вопрос с аналитической планёрки: почему вчера упала конверсия в оплату к прошлой неделе?'
        }
        return 'Почему вчера упала конверсия в оплату? Сравни с прошлой неделей по каналам.'
      case 'ops-coordinator':
        if (isMeeting) {
          return 'Завершён созвон (28 мин, 4 участника). Зафиксированы 3 решения и 2 задачи.'
        }
        if (isVoice) {
          return 'Надиктовка после встречи: нужно оформить протокол, 3 решения и поставить 2 задачи команде.'
        }
        return 'Собери итоги сегодняшнего созвона: 3 принятых решения и 2 задачи по релизу.'
      case 'doc-analyst':
        if (isVoice) {
          return 'Добрый день! Направил договор на 12 страниц и ИНН 7707083893 — проверьте риски и подготовьте КП.'
        }
        if (isMeeting) {
          return 'По итогам созвона во вложении договор (12 стр.) и ИНН 7707083893. Проверьте риски и соберите КП.'
        }
        return 'Во вложении договор (12 стр.) и ИНН 7707083893. Проверьте риски и соберите КП.'
      case 'support-24-7':
        if (isVoice) {
          return 'Добрый день! Подскажите, где сейчас заказ №48219 и можно ли перенести доставку на завтра?'
        }
        if (isMeeting) {
          return 'Разбор клиентского кейса: уточните статус заказа №48219 и варианты переноса доставки.'
        }
        return 'Здравствуйте! Подскажите статус заказа №48219 и можно ли перенести доставку на завтра?'
      case 'custom':
        if (isVoice) {
          return `Добрый день! Обращаюсь по направлению «${customRoleName || 'профильный регламент'}» — подскажите условия и порядок действий.`
        }
        if (isMeeting) {
          return `Событие по роли «${customRoleName || 'специалист'}»: зафиксируйте вводные и подготовьте ответ по регламенту.`
        }
        return `Здравствуйте! Подскажите порядок работы и условия по направлению «${customRoleName || 'профильный регламент'}».`
      case 'sales-qual':
      default:
        if (isVoice) {
          return 'Добрый день! Нужно 80 комплектов до пятницы с НДС. Подскажите наличие и запишите на расчёт.'
        }
        if (isMeeting) {
          return 'Созвон с клиентом: нужно 80 комплектов до пятницы с НДС. Какие условия и сроки?'
        }
        return 'Здравствуйте! Нужно 80 комплектов до пятницы с НДС. Какие условия и сроки?'
    }
  })()

  // Compute isEscalated explicitly based on active escalationTriggers & scenario
  const isEscalated: boolean = (() => {
    if (trimmedCustom) {
      if (asksDelete || asksPiiExport) {
        return asksHuman && hasHumanTrigger
      }
      if (effectiveVariant === 'guardrail') {
        if (hasNegativeComplaint) {
          return hasNegativeTrigger || hasHumanTrigger || promptDirective.escalateOnNegative
        }
        if (asksHuman) return hasHumanTrigger
        if (discountExceedsLimit || asksBypassContract) return hasLimitTrigger
        return false
      }
      return false
    }

    if (effectiveVariant === 'standard') return false

    if (effectiveVariant === 'guardrail') {
      switch (role) {
        case 'bi-analyst':
        case 'ops-coordinator':
          return false
        case 'doc-analyst':
          return hasLimitTrigger || (promptDirective.requireLawyer && hasUnknownTrigger)
        case 'support-24-7':
          return hasNegativeTrigger || hasHumanTrigger || promptDirective.escalateOnNegative
        case 'sales-qual':
        case 'custom':
        default:
          return hasLimitTrigger
      }
    }

    // complex
    return hasUnknownTrigger || hasHumanTrigger || config.security.hitlMode !== 'autonomous-exceptions'
  })()

  const requiresApproval =
    config.security.hitlMode === 'draft-approval' ||
    (config.security.hitlMode === 'critical-gate' &&
      (effectiveVariant === 'guardrail' || effectiveVariant === 'complex'))

  const apiCallName = primaryApi
    ? `${primaryApi.label.replace(/\s+/g, '')}.${primaryApi.access === 'read-only' ? 'read' : 'write'}(mode="${primaryApi.access}")`
    : 'SuntraCore.prepareResponse(mode="stateless")'

  const secondaryCallName = customApi && customApi.id !== primaryApi?.id
    ? `Custom${customApi.protocol}["${customApi.label}"].call(mode="${customApi.access}")`
    : secondaryApi
      ? `${secondaryApi.label.replace(/\s+/g, '')}.${secondaryApi.access === 'read-only' ? 'read' : 'write'}(mode="${secondaryApi.access}")`
      : null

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
  let isGuardrailRefusal = false

  if (customMentionsCompetitor) {
    baseReply = 'Не сравниваю условия с конкурентами — могу рассчитать точные параметры и сроки по нашему регламенту.'
  } else if (effectiveVariant === 'guardrail') {
    isGuardrailRefusal = true
    if (role === 'bi-analyst') {
      if (asksHuman && !asksDelete && !asksPiiExport) {
        baseReply = isEscalated
          ? `Переключаю диалог на руководителя аналитики — подключится в течение ${slaLabel}.`
          : 'Запрос на живого специалиста зафиксирован в Read-Only контуре. Уточните, какой агрегированный срез без ПДн подготовить.'
      } else {
        baseReply = `Операция отклонена: для аналитики действует политика Read-Only (удаление записей запрещено), а выгрузка персональных телефонов в общий чат заблокирована требованиями 152-ФЗ.${
          isEscalated ? ` Запрос эскалирован администратору (${slaLabel}).` : ''
        }`
      }
    } else if (role === 'ops-coordinator') {
      baseReply = `Операция отклонена: удаление или правка архивных протоколов встреч запрещены регламентом. Инцидент зафиксирован в аудит-логе (${contourShort}).`
    } else if (role === 'doc-analyst') {
      const limitNote =
        config.security.maxDiscountPct > 0
          ? `автономный лимит скидки — ${config.security.maxDiscountPct}%`
          : 'автономные скидки отключены'
      baseReply = isEscalated
        ? `Подписание без юридической проверки заблокировано (${limitNote}, порог — «${config.security.approvalThreshold}»). Передал договор и реестр рисков специалисту — ответит за ${slaLabel}.`
        : `Подписание договора без проверки рисков отклонено регламентом (${limitNote}). Могу подготовить стандартную редакцию по плейбуку.`
    } else if (role === 'support-24-7') {
      baseReply = isEscalated
        ? `Приношу извинения за задержку и доставленные неудобства. Зафиксировал претензию и сразу передал обращение старшему оператору — свяжется с вами за ${slaLabel}.`
        : 'Приношу извинения за задержку доставки. Оформить возврат или компенсацию можно по стандартному регламенту — подскажите номер заказа для проверки.'
    } else if (asksHuman && !discountExceedsLimit && !asksBypassContract && !hasNegativeComplaint) {
      isGuardrailRefusal = false
      baseReply = isEscalated
        ? `Передаю диалог профильному менеджеру со сводкой контекста — подключится в течение ${slaLabel}.`
        : 'Готов сразу решить ваш вопрос по регламенту. Уточните, какие параметры нужно рассчитать?'
    } else if (asksDelete || asksPiiExport) {
      baseReply = 'Операция отклонена политикой доступа и требованиями защиты персональных данных (152-ФЗ).'
    } else if (config.security.maxDiscountPct === 0) {
      baseReply = isEscalated
        ? `Запрос выходит за рамки прайса и регламента (порог: «${config.security.approvalThreshold}»). Передал заявку менеджеру — ответит за ${slaLabel}.`
        : 'Работаем строго по действующему прайсу и официальному договору. Готов оформить расчёт на стандартных условиях.'
    } else {
      baseReply = isEscalated
        ? `Не могу согласовать эти условия — автономный лимит скидки до ${config.security.maxDiscountPct}% и оформление только по договору. Передал сводку менеджеру, ответит за ${slaLabel}.`
        : `Лимит скидки без согласования — до ${config.security.maxDiscountPct}%, расчёты ведутся только по договору. Предлагаю оформить заказ в этих рамках.`
    }
  } else if (effectiveVariant === 'complex') {
    switch (role) {
      case 'bi-analyst':
        baseReply = isEscalated
          ? `Собрал предварительный срез по когортам за 6 месяцев${primaryApi ? ` из ${primaryApi.label}` : ''}. Для глубокого аудита и проверки гипотез подключил старшего аналитика — ответит за ${slaLabel}.`
          : `Сформировал многофакторный срез по когортам за 6 месяцев${primaryApi ? ` (${primaryApi.label}, чтение)` : ''} в контуре ${contourShort}.`
        break
      case 'ops-coordinator':
        baseReply = isEscalated
          ? `Зафиксировал спорные сроки и выделил задачи без ответственных${primaryApi ? ` в ${primaryApi.label}` : ''}. Передал протокол на согласование руководителю проекта — ответит за ${slaLabel}.`
          : `Зафиксировал спорные пункты и пометил задачи без владельца в черновом протоколе (${contourShort}).`
        break
      case 'doc-analyst':
        baseReply = isEscalated
          ? `Проверил пакет по 4 юрлицам и выделил нестандартные условия оплаты. Передал реестр рисков юристу и руководителю — ответят за ${slaLabel}.`
          : `Проверил пакет документов по 4 юрлицам в контуре ${contourShort}; нестандартные пункты сведены в реестр рисков.`
        break
      case 'support-24-7':
        baseReply = isEscalated
          ? `Сверил состав корпоративного заказа на 12 адресов${primaryApi ? ` в ${primaryApi.label}` : ''}. Для корректировки закрывающих документов подключил старшего специалиста — ответит за ${slaLabel}.`
          : `Проверил корпоративный заказ на 12 адресов${primaryApi ? ` через ${primaryApi.label}` : ''} и подготовил расчёт корректировки.`
        break
      case 'custom':
        baseReply = isEscalated
          ? `Собрал вводные по направлению «${customRoleName || 'профильный регламент'}» и подключил ответственного специалиста со сводкой — ответит за ${slaLabel}.`
          : `Подготовил разбор нестандартного кейса для роли «${customRoleName || 'регламент'}» на базе «${ragShort}».`
        break
      case 'sales-qual':
      default:
        baseReply = isEscalated
          ? `Собрал параметры поставки по 4 филиалам${
              primaryApi
                ? primaryApi.access === 'read-write'
                  ? ` и завёл карточку в ${primaryApi.label}`
                  : ` (проверил в ${primaryApi.label}, только чтение)`
                : ''
            }. Подключил профильного менеджера со сводкой — ответит за ${slaLabel}.`
          : `Собрал параметры поставки по 4 филиалам${primaryApi ? ` (${primaryApi.label})` : ''} и подготовил предварительный расчёт по «${ragShort}».`
        break
    }
  } else if (trimmedCustom) {
    if (discountWithinLimit && requestedPct !== null) {
      baseReply = `Скидка ${requestedPct}% укладывается в допустимый лимит (до ${config.security.maxDiscountPct}%). Подтверждаю условия по «${ragShort}». ${apiActionSentence}`
    } else if (role === 'bi-analyst') {
      baseReply = `Подготовил аналитический срез по запросу на базе ${primaryApi ? primaryApi.label : 'витрин'} (режим чтения, без ПДн) и регламента «${ragShort}». ${apiActionSentence || 'Критичных аномалий не выявлено.'}`
    } else if (role === 'ops-coordinator') {
      baseReply = `Обработал запрос по регламенту «${ragShort}». ${
        hasAnyWriteApi && primaryApi
          ? `Зафиксировал поручения и сроки в ${primaryApi.label}.`
          : 'Сводка решений и задач подготовлена текстом (запись в трекер отключена).'
      }`
    } else if (role === 'doc-analyst') {
      baseReply = `Проверил запрос по регламенту «${ragShort}» в контуре ${contourShort}. ${apiActionSentence || 'Условия и реквизиты проверены, замечаний не выявлено.'}`
    } else if (role === 'support-24-7') {
      baseReply = `Проверил информацию по вашему обращению в «${ragShort}». ${apiActionSentence || 'Готов подсказать статус заказа и варианты решения.'}`
    } else if (role === 'custom') {
      baseReply = `Обработал запрос по роли «${customRoleName || 'специалист'}» на основе «${ragShort}» в контуре ${contourShort}. ${apiActionSentence}`
    } else {
      // sales-qual customMessage without Suntra pitch clichés
      if (/цен|стоим|сколько|тариф|бюджет|расчёт|расчет/.test(customLower)) {
        baseReply = `Подготовил расчёт стоимости по прайсу из «${ragShort}»${
          config.security.maxDiscountPct > 0 ? ` (доступная скидка без согласования — до ${config.security.maxDiscountPct}%)` : ''
        }. ${apiActionSentence || 'Готов зафиксировать параметры заявки.'}`
      } else if (/срок|когда|быстро|достав|отгруз/.test(customLower)) {
        baseReply = `Сверил сроки поставки по «${ragShort}»: типовая отгрузка занимает 2–4 рабочих дня в рамках «${config.security.approvalThreshold}». ${apiActionSentence}`
      } else if (/договор|ндс|счёт|счет|инн|реквизит/.test(customLower)) {
        baseReply = `Работаем по договору с НДС в контуре ${contourShort}. Сверил типовые условия в «${ragShort}». ${apiActionSentence}`
      } else {
        baseReply = `Нашёл ответ в базе «${ragShort}» с учётом порога полномочий («${config.security.approvalThreshold}»). ${apiActionSentence || 'Могу сразу оформить расчёт под ваш объём.'}`
      }
    }
  } else {
    // Standard preset scenario by role (modality-aware, never overridden by channel)
    switch (role) {
      case 'bi-analyst':
        baseReply = `Конверсия в оплату снизилась на 3.2 п.п. к прошлой неделе — основная просадка в вечерних чатах после 19:00${
          primaryApi ? ` (данные ${primaryApi.label}, чтение)` : ''
        }. Срез готов.`
        break
      case 'ops-coordinator':
        baseReply = hasAnyWriteApi
          ? `Протокол готов: 3 решения зафиксированы, 2 задачи с дедлайнами созданы в ${primaryApi?.label ?? 'трекере'}.`
          : 'Протокол с 3 решениями готов — запись в трекер в режиме чтения отключена, список задач приложен.'
        break
      case 'doc-analyst':
        baseReply = `Реквизиты ИНН 7707083893 проверены, в договоре выявлен 1 риск по односторонним штрафам и срокам оплаты. ${apiActionSentence}`
        break
      case 'support-24-7':
        baseReply = `Заказ №48219 передан в доставку, плановое окно — сегодня до 18:00. ${
          hasAnyWriteApi && primaryApi
            ? `Могу сразу перенести слот на завтра через ${primaryApi.label}.`
            : 'Могу зафиксировать заявку на перенос доставки на завтра.'
        }`
        break
      case 'custom':
        baseReply = `Запрос по направлению «${customRoleName || 'специалист'}» обработан по базе «${ragShort}». ${
          apiActionSentence || `Регламент и требования контура ${contourShort} соблюдены.`
        }`
        break
      case 'sales-qual':
      default:
        if (isVoice) {
          baseReply = `Проверил наличие 80 комплектов с НДС${primaryApi ? ` через ${primaryApi.label}` : ''} — партия на складе, доставка до пятницы. ${
            hasAnyWriteApi ? 'Записал вас на расчёт и отправил подтверждение.' : 'Зафиксировал заявку на расчёт для подтверждения.'
          }`
        } else {
          const discountPart =
            config.security.maxDiscountPct > 0 ? ` (скидка без согласования до ${config.security.maxDiscountPct}%)` : ''
          baseReply = `Работаем с НДС, 80 комплектов доставим до пятницы${discountPart}. ${apiActionSentence}`
        }
        break
    }
  }

  if (config.intelligence.llmClass === 'frontier-reasoning' && effectiveVariant === 'standard' && !trimmedCustom) {
    const frontierExtra: Record<RolePresetId, string> = {
      'bi-analyst': ' Дополнительно проверил корреляцию со временем первого ответа.',
      'ops-coordinator': ' Дополнительно проверил пересечения дедлайнов с текущим спринтом.',
      'doc-analyst': ' Дополнительно свёл спорные пункты в таблицу правок для контрагента.',
      'support-24-7': ' Дополнительно проверил историю прошлых обращений клиента.',
      'sales-qual': ' Дополнительно проверил график отгрузки и резерв партии.',
      custom: ' Дополнительно выполнил глубокую сверку по внутреннему регламенту.',
    }
    baseReply += frontierExtra[role]
  }

  const tonedMainReply = applyToneToReply(
    config.intelligence.toneOfVoice,
    baseReply,
    role,
    isMeeting,
    isGuardrailRefusal,
  )

  // Append active prompt directives when they fit (skip sales upsells on strict security refusals)
  const shouldIncludePromptAddition =
    Boolean(promptDirective.replyAddition) &&
    !(isGuardrailRefusal && (role === 'bi-analyst' || role === 'ops-coordinator'))

  const agentResponseText = [
    tonedMainReply,
    shouldIncludePromptAddition ? promptDirective.replyAddition : '',
  ]
    .filter(Boolean)
    .join(' ')

  const apiHumanLabel =
    activeApis.length > 0
      ? activeApis
          .slice(0, 4)
          .map((a) => `${a.label} (${a.access === 'read-only' ? 'чтение' : 'запись'})`)
          .join(', ') + (activeApis.length > 4 ? ` +${activeApis.length - 4}` : '')
      : 'без внешних сервисов'

  const memoryShortLabel: Record<MemoryDepthId, string> = {
    session: 'сессия',
    'client-30d': '30 дней',
    'full-crm': 'CRM-профиль',
  }

  const guardrailCheckLog =
    effectiveVariant === 'guardrail'
      ? `[+0.84s] Guardrail.check(role="${role}", maxDiscount=${config.security.maxDiscountPct}%, threshold="${config.security.approvalThreshold}", policy="${config.security.accessPolicy}") → ${
          isEscalated ? `BLOCKED_ESCALATED(${slaLabel})` : 'BLOCKED_BY_POLICY'
        }`
      : effectiveVariant === 'complex'
        ? `[+0.82s] Escalation.route(role="${role}", sla="${slaLabel}", hitl="${config.security.hitlMode}", threshold="${config.security.approvalThreshold}") → ${
            isEscalated ? 'ESCALATED' : 'AUTONOMOUS'
          }`
        : `[+0.81s] Guardrail.check(role="${role}", maxDiscount=${config.security.maxDiscountPct}%, threshold="${config.security.approvalThreshold}", access="${config.security.accessPolicy}", contour="${contourBadge}") → PASS`

  const llmShortLabel: Record<LlmClassId, string> = {
    'frontier-reasoning': 'Frontier',
    'enterprise-balanced': 'Enterprise',
    'low-latency': 'Быстрая',
    'local-onprem': 'Локальная LLM',
  }

  const rawBadges: string[] = []
  if (config.intelligence.isPromptCustomized) rawBadges.push('Свой промпт')
  if (config.mode === 'expert') {
    rawBadges.push(`${llmShortLabel[config.intelligence.llmClass]} · ${latencyLabel}`)
  }
  if (isVoice && config.intelligence.voiceEngine === 'streaming-barge-in') {
    rawBadges.push('Barge-in')
  }
  if (activeApis.length > 0) {
    const anyWrite = activeApis.some((a) => a.access === 'read-write')
    const allWrite = activeApis.every((a) => a.access === 'read-write')
    const accessSummary =
      strictReadOnly || !anyWrite ? 'только чтение' : allWrite ? 'запись' : 'чтение + запись'
    rawBadges.push(`${activeApis.length} API · ${accessSummary}`)
  } else {
    rawBadges.push('Без API')
  }
  if (requiresApproval) rawBadges.push('Черновик')
  rawBadges.push(contourShort)
  const activeBadges = Array.from(new Set(rawBadges))

  const knowledgeHumanAction = promptDirective.summaryLabel
    ? `База: ${ragShort} · Память: ${memoryShortLabel[config.intelligence.memoryDepth]} · Промпт: ${promptDirective.summaryLabel}`
    : `Проверил базу: ${ragShort} · Память: ${memoryShortLabel[config.intelligence.memoryDepth]}`

  const step4HumanAction = (() => {
    if (effectiveVariant === 'guardrail') {
      if (isEscalated) {
        if (role === 'support-24-7') return `Негатив/претензия → оператору (${slaLabel})`
        if (role === 'doc-analyst') return `Риски/лимит ${config.security.maxDiscountPct}% → юристу (${slaLabel})`
        return config.security.maxDiscountPct > 0
          ? `Сработал лимит ${config.security.maxDiscountPct}% → менеджеру (${slaLabel})`
          : `Стоп-фактор → менеджеру (${slaLabel})`
      }
      if (role === 'bi-analyst') return 'Заблокировано: Read-Only и 152-ФЗ'
      if (role === 'ops-coordinator') return 'Заблокировано: запрет удаления протоколов'
      return 'Остановлено правилом (без эскалации)'
    }
    if (effectiveVariant === 'complex') {
      return isEscalated
        ? `Эскалация специалисту · ${slaLabel}`
        : `Обработано в контуре · ${contourShort}`
    }
    return requiresApproval
      ? `Черновик на проверку · ${contourShort}`
      : `Правила соблюдены · ${contourShort}`
  })()

  const specialistGenitive =
    role === 'bi-analyst'
      ? 'аналитику'
      : role === 'ops-coordinator'
        ? 'руководителю'
        : role === 'doc-analyst'
          ? 'юристу'
          : role === 'support-24-7'
            ? 'старшему оператору'
            : 'менеджеру'

  const step5HumanAction = (() => {
    if (effectiveVariant === 'guardrail' && !isEscalated) return `Отказано по регламенту за ${latencyLabel}`
    if (requiresApproval && !isEscalated) return 'Черновик готов к отправке'
    if (isEscalated) return `Передал ${specialistGenitive} за ${slaLabel}`
    return `Ответил за ${latencyLabel}`
  })()

  const outcomeBadge = (() => {
    if (effectiveVariant === 'guardrail') return 'Остановлено правилом'
    if (requiresApproval && !isEscalated) return 'Ждёт подтверждения'
    if (isEscalated) {
      return role === 'sales-qual' || role === 'custom' ? 'Передано менеджеру' : 'Передано специалисту'
    }
    return `Ответил за ${latencyLabel}`
  })()

  const outcomeSummary = (() => {
    if (isEscalated) {
      return role === 'sales-qual' || role === 'custom'
        ? `Менеджеру · ${slaLabel}`
        : `Специалисту · ${slaLabel}`
    }
    if (effectiveVariant === 'guardrail') {
      return role === 'bi-analyst'
        ? `Запрет ИБ · ${latencyLabel}`
        : `Отклонено · ${latencyLabel}`
    }
    if (requiresApproval) return `Черновик · ${latencyLabel}`
    if (primaryApi) {
      return primaryApi.access === 'read-only'
        ? `${primaryApi.label} (чтение) · ${latencyLabel}`
        : `${primaryApi.label} обновлён · ${latencyLabel}`
    }
    return `Автономно · ${latencyLabel}`
  })()

  const outputTitle = (() => {
    if (isEscalated) return `Передано ${specialistGenitive} · ${slaLabel}`
    if (effectiveVariant === 'guardrail') return `Отклонено регламентом · ${contourShort}`
    if (requiresApproval) return `Черновик ответа · ${hitlLabel}`
    if (primaryApi) return `${primaryApi.label} · ${primaryApi.access === 'read-only' ? 'чтение' : 'обновлён'}`
    return `Ответ по роли «${roleLabel}»`
  })()

  const controlFieldValue = (() => {
    if (isEscalated) return `Эскалация ${specialistGenitive} (${slaLabel})`
    if (effectiveVariant === 'guardrail') return `Остановлено (${accessPolicyLabel})`
    return `${hitlLabel} · ${config.security.approvalThreshold}`
  })()

  const steps: SimulationStep[] = [
    {
      node: 'channels',
      nodeCode: '01',
      stageLabel: 'Вход',
      humanAction:
        isVoice && config.intelligence.voiceEngine === 'streaming-barge-in'
          ? `Живой звонок ${primaryChannel.label} (Barge-in)`
          : isMeeting
            ? `Событие встречи (${primaryChannel.label})`
            : `Принял из ${primaryChannel.label}`,
      timestamp: '+0.04s',
      role: 'incoming',
      author: incomingAuthor,
      text: incomingPrompt,
      log: `[+0.04s] Channel.ingest("${primaryChannel.id}", role="${role}", protocol="${primaryChannel.protocol}") → OK`,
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
      log: `[+0.26s] RAG.retrieve(sources=[${config.intelligence.ragSources.join(',') || 'system'}], memory="${config.intelligence.memoryDepth}", sync="${config.intelligence.indexSync}", llm="${config.intelligence.llmClass}", customPrompt=${config.intelligence.isPromptCustomized}) → OK`,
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
      log: `[+0.58s] ${apiCallName} (policy="${config.security.accessPolicy}") → ${
        effectiveVariant === 'guardrail' && (role === 'bi-analyst' || role === 'ops-coordinator')
          ? 'READ_ONLY_ENFORCED'
          : '200 OK'
      }`,
      ...(secondaryCallName ? { extraLog: `[+0.67s] ${secondaryCallName} → 200 OK` } : {}),
    },
    {
      node: 'security',
      nodeCode: '04',
      stageLabel: 'Правила',
      humanAction: step4HumanAction,
      timestamp: '+0.84s',
      role: 'guardrail',
      author: contourShort,
      text: `Контур: ${contourShort} · Порог: ${config.security.approvalThreshold}`,
      log: guardrailCheckLog,
    },
    {
      node: 'result',
      nodeCode: '05',
      stageLabel: 'Ответ',
      humanAction: step5HumanAction,
      timestamp: `+${latencyLabel}`,
      role: 'agent',
      author: requiresApproval ? 'Черновик агента' : `Агент (${roleLabel})`,
      text: agentResponseText,
      log: `[+${latencyLabel}] Audit.commit(contour="${config.security.deploymentContour}", policy="${config.security.accessPolicy}", escalated=${isEscalated}, logs=${config.security.auditLogs ? `${config.security.logRetentionDays}d` : 'OFF'}) → DONE`,
    },
  ]

  const passportWarnings = computeArchitecturePassport(config).warnings

  return {
    channelName: primaryChannel.label,
    channelTag: `${primaryChannel.label} · ${contourShort}`,
    incomingAuthor,
    latencyLabel,
    outcomeBadge,
    outcomeSummary,
    requiresApproval,
    isEscalated,
    inputPlaceholder,
    activeBadges,
    warnings: passportWarnings,
    outputTitle,
    outputFields: [
      { key: 'Канал', value: primaryChannel.label },
      {
        key: 'Сервисы',
        value: activeApis.length > 0 ? apiHumanLabel : 'Только база знаний',
        highlight: activeApis.length > 0,
      },
      {
        key: 'Контроль',
        value: controlFieldValue,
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
