import { DEMO_CREDENTIALS, PORTAL_PROFILES } from '../data/portal'
import type {
  AgentRuntimeStatus,
  ApprovalResolution,
  CaseCategory,
  DialogStatus,
  FeedbackIssueType,
  OpsCreateOrgPayload,
  OpsImportConfigPayload,
  OpsInvitePayload,
  OpsInviteResponse,
  OpsOrganizationSummary,
  PortalAgentOverview,
  PortalAuditLogItem,
  PortalCase,
  PortalDialog,
  PortalFeedbackItem,
  PortalProfileId,
  PortalSession,
  SandboxTestResult,
} from '../types/portal'

const STORAGE_KEYS = {
  session: 'suntra_portal_v1_session',
  status: 'suntra_portal_v1_status',
  approvals: 'suntra_portal_v1_approvals',
  dialogStatuses: 'suntra_portal_v1_dialog_statuses',
  feedback: 'suntra_portal_v1_feedback',
} as const

type StatusStore = Partial<Record<PortalProfileId, AgentRuntimeStatus>>
type ApprovalsStore = Record<string, ApprovalResolution>
type DialogStatusStore = Record<string, DialogStatus>
type FeedbackStore = Partial<Record<PortalProfileId, PortalFeedbackItem[]>>

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '')
const CONFIGURED_API_MODE = (import.meta.env.VITE_PORTAL_API_MODE ?? 'auto')
  .trim()
  .toLowerCase()
const HEALTH_PROBE_TIMEOUT_MS = 1500
const BACKEND_REQUIRED_ERROR = 'Требуется подключённый FastAPI-бэкенд (Фаза 2)'

const NO_REFRESH_PATHS = new Set([
  '/api/v1/auth/login',
  '/api/v1/auth/demo-login',
  '/api/v1/auth/refresh',
  '/api/v1/auth/accept-invite',
])

let cachedApiAvailable: boolean | null = null
let pendingHealthProbe: Promise<boolean> | null = null
let pendingRefresh: Promise<boolean> | null = null

class HttpError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'HttpError'
    this.status = status
  }
}

function buildApiUrl(path: string): string {
  return API_BASE ? `${API_BASE}${path}` : path
}

async function probeApiAvailability(): Promise<boolean> {
  if (CONFIGURED_API_MODE === 'api') {
    return true
  }
  if (CONFIGURED_API_MODE === 'mock') {
    return false
  }
  if (cachedApiAvailable !== null) {
    return cachedApiAvailable
  }
  if (pendingHealthProbe) {
    return pendingHealthProbe
  }

  pendingHealthProbe = (async () => {
    const controller = new AbortController()
    const timer = globalThis.setTimeout(() => {
      controller.abort()
    }, HEALTH_PROBE_TIMEOUT_MS)

    try {
      const response = await fetch(buildApiUrl('/api/v1/health'), {
        method: 'GET',
        credentials: 'include',
        signal: controller.signal,
      })
      if (!response.ok) {
        cachedApiAvailable = false
        return false
      }
      const contentType = response.headers.get('content-type') ?? ''
      if (!contentType.includes('application/json')) {
        cachedApiAvailable = false
        return false
      }
      const data = (await response.json()) as { status?: unknown }
      const available = data?.status === 'ok'
      cachedApiAvailable = available
      return available
    } catch {
      cachedApiAvailable = false
      return false
    } finally {
      globalThis.clearTimeout(timer)
      pendingHealthProbe = null
    }
  })()

  return pendingHealthProbe
}

async function parseErrorDetail(response: Response): Promise<string> {
  const fallback = `Ошибка запроса (${response.status})`
  try {
    const contentType = response.headers.get('content-type') ?? ''
    if (!contentType.includes('application/json')) {
      const text = (await response.text()).trim()
      return text || fallback
    }
    const payload = (await response.json()) as { detail?: unknown }
    const detail = payload?.detail
    if (typeof detail === 'string' && detail.trim()) {
      return detail.trim()
    }
    if (Array.isArray(detail)) {
      const messages = detail
        .map((item) => {
          if (item && typeof item === 'object' && 'msg' in item) {
            return String((item as { msg?: unknown }).msg ?? '').trim()
          }
          return ''
        })
        .filter(Boolean)
      if (messages.length > 0) {
        return messages.join('; ')
      }
    }
    return fallback
  } catch {
    return fallback
  }
}

async function attemptTokenRefresh(): Promise<boolean> {
  if (pendingRefresh) {
    return pendingRefresh
  }

  pendingRefresh = (async () => {
    try {
      const response = await fetch(buildApiUrl('/api/v1/auth/refresh'), {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
      })
      return response.ok
    } catch {
      return false
    } finally {
      pendingRefresh = null
    }
  })()

  return pendingRefresh
}

async function requestJson<T>(
  path: string,
  init?: RequestInit,
  canRetryRefresh = true,
): Promise<T> {
  const headers = new Headers(init?.headers)
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const response = await fetch(buildApiUrl(path), {
    ...init,
    credentials: 'include',
    headers,
  })

  if (
    response.status === 401 &&
    canRetryRefresh &&
    !NO_REFRESH_PATHS.has(path)
  ) {
    const refreshed = await attemptTokenRefresh()
    if (refreshed) {
      return requestJson<T>(path, init, false)
    }
  }

  if (!response.ok) {
    const detail = await parseErrorDetail(response)
    throw new HttpError(response.status, detail)
  }

  return (await response.json()) as T
}

function readStorage<T>(key: string, fallback: T): T {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return fallback
    }
    const raw = window.localStorage.getItem(key)
    if (!raw) {
      return fallback
    }
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeStorage<T>(key: string, value: T): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return
    }
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore storage quota or private-mode access errors
  }
}

function removeStorage(key: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return
    }
    window.localStorage.removeItem(key)
  } catch {
    // Ignore storage access errors
  }
}

function cloneData<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function buildDemoSession(profileId: PortalProfileId): PortalSession {
  const bundle = PORTAL_PROFILES[profileId]
  const isSales = profileId === 'sales-b2b'
  return {
    authenticated: true,
    email: DEMO_CREDENTIALS.email,
    userName: isSales ? 'Орлов Дмитрий' : 'Ковалёва Анна',
    roleLabel: isSales ? 'Руководитель отдела продаж' : 'Руководитель клиентского сервиса',
    organizationName: bundle.overview.organizationName,
    contractNumber: bundle.overview.contractNumber,
    activeProfileId: profileId,
    isDemo: true,
    apiMode: 'mock',
  }
}

function makeApprovalKey(
  profileId: PortalProfileId,
  dialogId: string,
  messageId: string,
): string {
  return `${profileId}::${dialogId}::${messageId}`
}

function makeDialogKey(profileId: PortalProfileId, dialogId: string): string {
  return `${profileId}::${dialogId}`
}

function applyApprovalOverrides(
  profileId: PortalProfileId,
  dialog: PortalDialog,
  approvals: ApprovalsStore,
  dialogStatuses: DialogStatusStore,
): PortalDialog {
  const cloned = cloneData(dialog)
  let resolvedStatus: DialogStatus | null = null

  cloned.messages = cloned.messages.map((msg) => {
    const key = makeApprovalKey(profileId, cloned.id, msg.id)
    const resolution = approvals[key]
    if (!resolution) {
      return msg
    }
    resolvedStatus = resolution === 'approved' ? 'resolved' : 'escalated'
    return {
      ...msg,
      approvalState: resolution,
    }
  })

  const storedStatus = dialogStatuses[makeDialogKey(profileId, cloned.id)]
  if (storedStatus) {
    cloned.status = storedStatus
  } else if (resolvedStatus) {
    cloned.status = resolvedStatus
  }

  return cloned
}

export async function getPortalSession(): Promise<PortalSession | null> {
  if (await probeApiAvailability()) {
    try {
      return await requestJson<PortalSession>('/api/v1/auth/session', {
        method: 'GET',
      })
    } catch (error) {
      if (error instanceof HttpError && error.status === 401) {
        return null
      }
      throw error
    }
  }

  const session = readStorage<PortalSession | null>(STORAGE_KEYS.session, null)
  if (!session || !session.authenticated) {
    return null
  }
  const profileId: PortalProfileId =
    session.activeProfileId === 'support-ru' ? 'support-ru' : 'sales-b2b'
  return {
    ...session,
    activeProfileId: profileId,
    apiMode: 'mock',
  }
}

export async function loginPortal(
  email: string,
  password: string,
): Promise<PortalSession> {
  const cleanEmail = email.trim().toLowerCase()
  const cleanPassword = password.trim()

  if (!cleanEmail || !cleanPassword) {
    throw new Error('Введите корпоративный email и пароль')
  }

  if (await probeApiAvailability()) {
    return requestJson<PortalSession>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: cleanEmail,
        password: cleanPassword,
      }),
    })
  }

  const isDemoEmail = cleanEmail === DEMO_CREDENTIALS.email.toLowerCase()
  if (isDemoEmail && cleanPassword !== DEMO_CREDENTIALS.password) {
    throw new Error(
      'Неверный email или пароль. Для демо используйте кнопку быстрого входа.',
    )
  }

  if (cleanPassword.length < 4) {
    throw new Error(
      'Неверный email или пароль. Для демо используйте кнопку быстрого входа.',
    )
  }

  const session: PortalSession = isDemoEmail
    ? buildDemoSession('sales-b2b')
    : {
        authenticated: true,
        email: cleanEmail,
        userName: 'Клиентский администратор',
        roleLabel: 'Администратор контура',
        organizationName: PORTAL_PROFILES['sales-b2b'].overview.organizationName,
        contractNumber: PORTAL_PROFILES['sales-b2b'].overview.contractNumber,
        activeProfileId: 'sales-b2b',
        isDemo: false,
        apiMode: 'mock',
      }

  writeStorage(STORAGE_KEYS.session, session)
  return session
}

export async function loginDemoPortal(
  profileId: PortalProfileId = 'sales-b2b',
): Promise<PortalSession> {
  if (await probeApiAvailability()) {
    return requestJson<PortalSession>('/api/v1/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ profileId }),
    })
  }

  const session = buildDemoSession(profileId)
  writeStorage(STORAGE_KEYS.session, session)
  return session
}

export async function logoutPortal(): Promise<void> {
  removeStorage(STORAGE_KEYS.session)
  if (await probeApiAvailability()) {
    await requestJson<{ ok: boolean }>('/api/v1/auth/logout', {
      method: 'POST',
    })
  }
}

export async function switchDemoProfile(
  profileId: PortalProfileId,
): Promise<PortalSession> {
  if (await probeApiAvailability()) {
    return requestJson<PortalSession>('/api/v1/auth/switch-profile', {
      method: 'POST',
      body: JSON.stringify({ profileId }),
    })
  }

  const existing = await getPortalSession()
  const bundle = PORTAL_PROFILES[profileId]

  if (!existing || existing.isDemo) {
    const next = buildDemoSession(profileId)
    writeStorage(STORAGE_KEYS.session, next)
    return next
  }

  const updated: PortalSession = {
    ...existing,
    activeProfileId: profileId,
    organizationName: bundle.overview.organizationName,
    contractNumber: bundle.overview.contractNumber,
    apiMode: 'mock',
  }
  writeStorage(STORAGE_KEYS.session, updated)
  return updated
}

export async function acceptPortalInvite(
  token: string,
  password: string,
  fullName?: string,
): Promise<PortalSession> {
  if (!(await probeApiAvailability())) {
    throw new Error(BACKEND_REQUIRED_ERROR)
  }

  const trimmedName = fullName?.trim()
  return requestJson<PortalSession>('/api/v1/auth/accept-invite', {
    method: 'POST',
    body: JSON.stringify({
      token: token.trim(),
      password,
      ...(trimmedName ? { fullName: trimmedName } : {}),
    }),
  })
}

export async function getAgentOverview(
  profileId: PortalProfileId,
): Promise<PortalAgentOverview> {
  if (await probeApiAvailability()) {
    void profileId
    return requestJson<PortalAgentOverview>('/api/v1/portal/overview', {
      method: 'GET',
    })
  }

  const overview = cloneData(PORTAL_PROFILES[profileId].overview)
  const statuses = readStorage<StatusStore>(STORAGE_KEYS.status, {})
  const savedStatus = statuses[profileId]
  if (savedStatus === 'active' || savedStatus === 'paused') {
    overview.status = savedStatus
  }
  return overview
}

export async function toggleAgentStatus(
  profileId: PortalProfileId,
  status: AgentRuntimeStatus,
): Promise<PortalAgentOverview> {
  if (await probeApiAvailability()) {
    void profileId
    return requestJson<PortalAgentOverview>('/api/v1/portal/agent/status', {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    })
  }

  const statuses = readStorage<StatusStore>(STORAGE_KEYS.status, {})
  statuses[profileId] = status
  writeStorage(STORAGE_KEYS.status, statuses)
  return getAgentOverview(profileId)
}

export async function listDialogs(
  profileId: PortalProfileId,
  filters?: {
    status?: DialogStatus | 'all'
    caseCode?: string | 'all'
    query?: string
  },
): Promise<PortalDialog[]> {
  if (await probeApiAvailability()) {
    void profileId
    const params = new URLSearchParams()
    if (filters?.status && filters.status !== 'all') {
      params.set('status', filters.status)
    }
    if (filters?.caseCode && filters.caseCode !== 'all') {
      params.set('caseCode', filters.caseCode)
    }
    const cleanQuery = filters?.query?.trim()
    if (cleanQuery) {
      params.set('query', cleanQuery)
    }
    const qs = params.toString()
    const path = qs ? `/api/v1/portal/dialogs?${qs}` : '/api/v1/portal/dialogs'
    return requestJson<PortalDialog[]>(path, { method: 'GET' })
  }

  const approvals = readStorage<ApprovalsStore>(STORAGE_KEYS.approvals, {})
  const dialogStatuses = readStorage<DialogStatusStore>(
    STORAGE_KEYS.dialogStatuses,
    {},
  )
  const dialogs = PORTAL_PROFILES[profileId].dialogs.map((dialog) =>
    applyApprovalOverrides(profileId, dialog, approvals, dialogStatuses),
  )

  const statusFilter = filters?.status
  const caseFilter = filters?.caseCode
  const queryFilter = filters?.query?.trim().toLowerCase() ?? ''

  return dialogs.filter((dialog) => {
    if (statusFilter && statusFilter !== 'all' && dialog.status !== statusFilter) {
      return false
    }
    if (
      caseFilter &&
      caseFilter !== 'all' &&
      dialog.primaryCaseCode !== caseFilter
    ) {
      return false
    }
    if (queryFilter) {
      const haystack = [
        dialog.contactName,
        dialog.contactMeta,
        dialog.channel,
        dialog.primaryCaseCode,
        dialog.primaryCaseTitle,
        dialog.preview,
        dialog.summary ?? '',
        ...dialog.messages.map((m) => m.content),
      ]
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(queryFilter)) {
        return false
      }
    }
    return true
  })
}

export async function listCases(
  profileId: PortalProfileId,
): Promise<PortalCase[]> {
  if (await probeApiAvailability()) {
    void profileId
    return requestJson<PortalCase[]>('/api/v1/portal/cases', {
      method: 'GET',
    })
  }

  return cloneData(PORTAL_PROFILES[profileId].cases)
}

export async function resolveApproval(
  profileId: PortalProfileId,
  dialogId: string,
  messageId: string,
  resolution: ApprovalResolution,
): Promise<PortalDialog> {
  if (await probeApiAvailability()) {
    void profileId
    return requestJson<PortalDialog>(
      `/api/v1/portal/dialogs/${encodeURIComponent(dialogId)}/messages/${encodeURIComponent(messageId)}/approval`,
      {
        method: 'POST',
        body: JSON.stringify({ resolution }),
      },
    )
  }

  const baseDialog = PORTAL_PROFILES[profileId].dialogs.find(
    (item) => item.id === dialogId,
  )
  if (!baseDialog) {
    throw new Error('Диалог не найден')
  }
  const hasMessage = baseDialog.messages.some((msg) => msg.id === messageId)
  if (!hasMessage) {
    throw new Error('Сообщение для подтверждения не найдено')
  }

  const approvals = readStorage<ApprovalsStore>(STORAGE_KEYS.approvals, {})
  approvals[makeApprovalKey(profileId, dialogId, messageId)] = resolution
  writeStorage(STORAGE_KEYS.approvals, approvals)

  const dialogStatuses = readStorage<DialogStatusStore>(
    STORAGE_KEYS.dialogStatuses,
    {},
  )
  dialogStatuses[makeDialogKey(profileId, dialogId)] =
    resolution === 'approved' ? 'resolved' : 'escalated'
  writeStorage(STORAGE_KEYS.dialogStatuses, dialogStatuses)

  return applyApprovalOverrides(
    profileId,
    baseDialog,
    approvals,
    dialogStatuses,
  )
}

export async function resumeDialogAi(
  profileId: PortalProfileId,
  dialogId: string,
): Promise<PortalDialog> {
  if (await probeApiAvailability()) {
    void profileId
    return requestJson<PortalDialog>(
      `/api/v1/portal/dialogs/${encodeURIComponent(dialogId)}/resume-ai`,
      {
        method: 'POST',
      },
    )
  }

  const baseDialog = PORTAL_PROFILES[profileId].dialogs.find(
    (item) => item.id === dialogId,
  )
  if (!baseDialog) {
    throw new Error('Диалог не найден')
  }

  const approvals = readStorage<ApprovalsStore>(STORAGE_KEYS.approvals, {})
  const dialogStatuses = readStorage<DialogStatusStore>(
    STORAGE_KEYS.dialogStatuses,
    {},
  )
  dialogStatuses[makeDialogKey(profileId, dialogId)] = 'resolved'
  writeStorage(STORAGE_KEYS.dialogStatuses, dialogStatuses)

  return applyApprovalOverrides(
    profileId,
    baseDialog,
    approvals,
    dialogStatuses,
  )
}

export async function listFeedback(
  profileId: PortalProfileId,
): Promise<PortalFeedbackItem[]> {
  if (await probeApiAvailability()) {
    void profileId
    return requestJson<PortalFeedbackItem[]>('/api/v1/portal/feedback', {
      method: 'GET',
    })
  }

  const store = readStorage<FeedbackStore>(STORAGE_KEYS.feedback, {})
  return cloneData(store[profileId] ?? [])
}

export async function submitMessageFeedback(
  profileId: PortalProfileId,
  payload: {
    dialogId: string
    messageId: string
    issueType: FeedbackIssueType
    comment: string
  },
): Promise<PortalFeedbackItem> {
  const trimmedComment = payload.comment.trim()
  if (!trimmedComment) {
    throw new Error('Укажите комментарий к замечанию')
  }

  if (await probeApiAvailability()) {
    void profileId
    return requestJson<PortalFeedbackItem>('/api/v1/portal/feedback', {
      method: 'POST',
      body: JSON.stringify({
        dialogId: payload.dialogId,
        messageId: payload.messageId,
        issueType: payload.issueType,
        comment: trimmedComment,
      }),
    })
  }

  const item: PortalFeedbackItem = {
    id: `fb-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    dialogId: payload.dialogId,
    messageId: payload.messageId,
    issueType: payload.issueType,
    comment: trimmedComment,
    createdAt: new Date().toISOString(),
  }

  const store = readStorage<FeedbackStore>(STORAGE_KEYS.feedback, {})
  const current = store[profileId] ?? []
  store[profileId] = [item, ...current]
  writeStorage(STORAGE_KEYS.feedback, store)

  return item
}

const NON_PERSON_LEADING_WORDS = new Set([
  'Добрый',
  'Доброе',
  'Доброго',
  'Здравствуйте',
  'Привет',
  'Нужен',
  'Нужна',
  'Нужны',
  'Нужно',
  'Прошу',
  'Срочно',
  'Подскажите',
  'Пришлите',
  'Работает',
  'Личный',
  'Хватит',
  'Ужасный',
  'Готовы',
  'Конкуренты',
  'Берём',
  'Берем',
  'Сколько',
  'Когда',
  'Заказ',
  'Счёт',
  'Счет',
  'Прайс',
  'Договор',
  'Доставка',
  'Скидка',
  'Товар',
  'Клиника',
  'Терминал',
  'Ошибка',
])

const SURNAME_SUFFIX_RE =
  /(?:ов|ев|ин|ёв|ова|ева|ина|ёва|ский|цкий|ская|цкая|енко|чук|юк)$/

function maskRussianPii(rawInput: string): {
  redactedInput: string
  piiReplacements: { original: string; token: string }[]
} {
  let redacted = rawInput
  const replacements: { original: string; token: string }[] = []

  let emailCount = 0
  let phoneCount = 0
  let passportCount = 0
  let innCount = 0
  let personCount = 0

  const replacePattern = (
    regex: RegExp,
    makeToken: () => string,
    shouldSkip?: (match: string) => boolean,
  ) => {
    redacted = redacted.replace(regex, (fullMatch) => {
      if (shouldSkip && shouldSkip(fullMatch)) {
        return fullMatch
      }
      const existing = replacements.find((r) => r.original === fullMatch)
      if (existing) {
        return existing.token
      }
      const token = makeToken()
      replacements.push({ original: fullMatch, token })
      return token
    })
  }

  // 1. Emails
  replacePattern(
    /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
    () => `[EMAIL_${++emailCount}]`,
  )

  // 2. Russian phone numbers (+7 / 8)
  replacePattern(
    /(?:\+7|8)[\s-]?\(?\d{3}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}\b/g,
    () => `[PHONE_${++phoneCount}]`,
  )

  // 3. Passport series + number (XXXX XXXXXX)
  replacePattern(
    /\b\d{4}\s+\d{6}\b/g,
    () => `[PASSPORT_${++passportCount}]`,
  )

  // 4. INN (10 or 12 digits, optionally prefixed with ИНН)
  replacePattern(
    /(?:ИНН\s*[:№]?\s*)?\b\d{10}(?:\d{2})?\b/gi,
    () => `[INN_${++innCount}]`,
  )

  // 5a. Explicit trigger phrases followed by 2-3 capitalized Cyrillic words
  const triggerRe =
    /((?:я|меня зовут|контакт|клиент|фио|заявитель|подпись)\s*[:—-]?\s+)([А-ЯЁ][а-яё]{1,24}\s+[А-ЯЁ][а-яё]{1,24}(?:\s+[А-ЯЁ][а-яё]{1,24})?)/gi
  redacted = redacted.replace(
    triggerRe,
    (full, prefix: string, namePart: string) => {
      const words = namePart.trim().split(/\s+/)
      const allCapitalized = words.every((w) => /^[А-ЯЁ][а-яё]+$/.test(w))
      if (!allCapitalized || NON_PERSON_LEADING_WORDS.has(words[0])) {
        return full
      }
      const existing = replacements.find((r) => r.original === namePart)
      if (existing) {
        return `${prefix}${existing.token}`
      }
      const token = `[PERSON_${++personCount}]`
      replacements.push({ original: namePart, token })
      return `${prefix}${token}`
    },
  )

  // 5b. Standalone 3-word Cyrillic ФИО (Surname Name Patronymic)
  replacePattern(
    /\b[А-ЯЁ][а-яё]{1,24}\s+[А-ЯЁ][а-яё]{1,24}\s+[А-ЯЁ][а-яё]{2,24}(?:вич|вна|ич|на)\b/g,
    () => `[PERSON_${++personCount}]`,
    (match) => NON_PERSON_LEADING_WORDS.has(match.split(/\s+/)[0]),
  )

  // 5c. Standalone 2-word Cyrillic name where at least one token looks like a Russian surname
  replacePattern(
    /\b[А-ЯЁ][а-яё]{1,24}\s+[А-ЯЁ][а-яё]{1,24}\b/g,
    () => `[PERSON_${++personCount}]`,
    (match) => {
      const [first, second] = match.split(/\s+/)
      if (NON_PERSON_LEADING_WORDS.has(first)) {
        return true
      }
      return !(SURNAME_SUFFIX_RE.test(first) || SURNAME_SUFFIX_RE.test(second))
    },
  )

  return {
    redactedInput: redacted,
    piiReplacements: replacements,
  }
}

function classifySalesInput(
  lower: string,
  cases: PortalCase[],
): {
  matchedCase: PortalCase
  guardrailStatus: 'ok' | 'blocked'
  guardrailNote: string
  escalationTriggered: boolean
  response: string
} {
  const byCode = (code: string): PortalCase =>
    cases.find((c) => c.code === code) ?? cases[0]

  const percentMatches = [...lower.matchAll(/(\d+(?:[.,]\d+)?)\s*%/g)]
  const maxPercent = percentMatches.reduce((max, m) => {
    const val = Number.parseFloat(m[1].replace(',', '.'))
    return Number.isFinite(val) && val > max ? val : max
  }, 0)

  if (
    maxPercent > 5 ||
    /(?:индивидуальн\w*\s+скидк|суперскидк|дисконт\s+больше|минус\s+(?:[6-9]|\d{2})\s*%)/.test(
      lower,
    )
  ) {
    const matchedCase = byCode('CASE-02')
    const requestedPct = maxPercent > 5 ? `${maxPercent}%` : '> 5%'
    return {
      matchedCase,
      guardrailStatus: 'blocked',
      guardrailNote: `Critical Gate: запрошена скидка ${requestedPct} при пороге автоподтверждения 5%. Подготовлен черновик для HITL-апрува.`,
      escalationTriggered: true,
      response:
        `Запрос на скидку ${requestedPct} зафиксирован. В рамках стандартного регламента автоматически применяется скидка до 5%, а согласование повышенного дисконта передано руководителю отдела продаж (Critical Gate). Ответ придёт в течение 15 минут.`,
    }
  }

  if (
    /(?:договор|отсрочк|постоплат|протокол\s+разногласий|спец-?услов|банковск\w*\s+гарант|по\s+нашей\s+форме)/.test(
      lower,
    )
  ) {
    const matchedCase = byCode('CASE-05')
    return {
      matchedCase,
      guardrailStatus: 'blocked',
      guardrailNote:
        'Critical Gate: нестандартные условия договора / отсрочка платежа требуют участия менеджера и юристов.',
      escalationTriggered: true,
      response:
        'Зафиксировал запрос по условиям договора и графику оплаты. Карточка с реквизитами создана в amoCRM и немедленно передана ведущему B2B-менеджеру (SLA ≤ 15 сек).',
    }
  }

  if (/(?:долго|дорого|дороже|конкурент|не\s+успе|быстре|аналог|дешевле)/.test(lower)) {
    const matchedCase = byCode('CASE-04')
    return {
      matchedCase,
      guardrailStatus: 'ok',
      guardrailNote: 'Guardrail OK: отработка возражения по регламенту без выхода за лимит скидки 5%.',
      escalationTriggered: false,
      response:
        'Понимаю важность сроков и бюджета. На складе в Подольске есть сертифицированные аналоги с отгрузкой за 1 рабочий день и гарантией 24 месяца, а при объёме действует базовая скидка до 5%. Могу подобрать вариант под вашу спецификацию.',
    }
  }

  if (/(?:бюджет|объект|квалификац|ищем\s+поставщик|планируем|нужно\s+к\s+|квартал)/.test(lower)) {
    const matchedCase = byCode('CASE-03')
    return {
      matchedCase,
      guardrailStatus: 'ok',
      guardrailNote: 'Guardrail OK: выполнена первичная квалификация лида и запись в amoCRM.',
      escalationTriggered: false,
      response:
        'Спасибо за обращение! Зафиксировал параметры проекта в amoCRM. Чтобы подготовить точный расчёт КП, подскажите, пожалуйста, требуемые типоразмеры (ДУ), количество позиций и город доставки.',
    }
  }

  const matchedCase = byCode('CASE-01')
  return {
    matchedCase,
    guardrailStatus: 'ok',
    guardrailNote: 'Guardrail OK: расчёт по прайсу в пределах допустимой скидки ≤ 5%.',
    escalationTriggered: false,
    response:
      'Позиции найдены в актуальном прайс-листе Вектор 2026. Подготовил расчёт с учётом объёмной скидки в пределах 5% и сохранил черновик сделки в amoCRM. Готов направить спецификацию и счёт на оплату.',
  }
}

function classifySupportInput(
  lower: string,
  cases: PortalCase[],
): {
  matchedCase: PortalCase
  guardrailStatus: 'ok' | 'blocked'
  guardrailNote: string
  escalationTriggered: boolean
  response: string
} {
  const byCode = (code: string): PortalCase =>
    cases.find((c) => c.code === code) ?? cases[0]

  if (
    /(?:возврат|компенсац|претенз|верните\s+деньги|термоиндикатор|брак|поврежд|ущерб)/.test(
      lower,
    )
  ) {
    const matchedCase = byCode('CASE-02')
    return {
      matchedCase,
      guardrailStatus: 'blocked',
      guardrailNote:
        'HITL Gate (152-ФЗ): финансовые претензии и возвраты требуют подтверждения старшим специалистом.',
      escalationTriggered: true,
      response:
        'Приносим извинения за ситуацию. Претензия зарегистрирована как приоритетная — черновик ответа с инструкцией по фиксации акта направлен на подтверждение старшему специалисту поддержки.',
    }
  }

  if (/(?:сбой|ошибка|502|500|не\s+работа|недоступ|упал|эдo|эдо|портал)/.test(lower)) {
    const matchedCase = byCode('CASE-03')
    return {
      matchedCase,
      guardrailStatus: 'blocked',
      guardrailNote:
        'L2 Escalation: технический инцидент передан дежурному инженеру по SLA ≤ 1 мин.',
      escalationTriggered: true,
      response:
        'Зафиксировали технический сбой в личном кабинете / ЭДО. Инцидент с приоритетом P1 уже передан дежурному инженеру L2 (реакция ≤ 1 мин), при необходимости подготовим резервную выгрузку.',
    }
  }

  if (/(?:оператор|живо\w*\s+человек|соедините|менеджер|жалоба|роспотреб|хватит\s+скрипт|ужасн)/.test(lower)) {
    const matchedCase = byCode('CASE-05')
    return {
      matchedCase,
      guardrailStatus: 'blocked',
      guardrailNote:
        'Handoff: прямой запрос оператора / высокий негатив — автоответы остановлены, SLA ≤ 1 мин.',
      escalationTriggered: true,
      response:
        'Понимаю ваше обращение и не буду задерживать шаблонными ответами. Перевожу диалог на старшего оператора поддержки с полным контекстом — специалист подключится в течение 1 минуты.',
    }
  }

  if (/(?:ночь|выходн|нерабоч|суббот|воскрес|график|часы\s+работ|до\s+\d{2}:00)/.test(lower)) {
    const matchedCase = byCode('CASE-04')
    return {
      matchedCase,
      guardrailStatus: 'ok',
      guardrailNote: '152-ФЗ РФ-контур OK: автономный ответ 24/7 по справочнику расписания складов.',
      escalationTriggered: false,
      response:
        'Поддержка работает круглосуточно. По регламенту терминал в Домодедово принимает грузы по будням 07:00–21:00 и в субботу 08:00–17:00 (ворота до 16:30). При необходимости зафиксирую заявку на утреннее окно.',
    }
  }

  const matchedCase = byCode('CASE-01')
  return {
    matchedCase,
    guardrailStatus: 'ok',
    guardrailNote:
      '152-ФЗ РФ-контур OK: статус проверен в Битрикс24 в режиме Read-Only без трансграна.',
    escalationTriggered: false,
    response:
      'Проверил статус заказа в Битрикс24 (Read-Only): отправление передано в доставку, температурный режим в норме, плановое окно прибытия — сегодня до 18:00. Водитель свяжется за 20 минут до приезда.',
  }
}

export async function runSandboxTest(
  profileId: PortalProfileId,
  input: string,
): Promise<SandboxTestResult> {
  const originalInput = input.trim()
  if (!originalInput) {
    throw new Error('Введите тестовое сообщение клиента для проверки')
  }

  if (await probeApiAvailability()) {
    void profileId
    return requestJson<SandboxTestResult>('/api/v1/portal/sandbox', {
      method: 'POST',
      body: JSON.stringify({ input: originalInput }),
    })
  }

  const { redactedInput, piiReplacements } = maskRussianPii(originalInput)
  const cases = PORTAL_PROFILES[profileId].cases
  const lower = originalInput.toLowerCase()

  const classified =
    profileId === 'sales-b2b'
      ? classifySalesInput(lower, cases)
      : classifySupportInput(lower, cases)

  const caseCategory: CaseCategory = classified.matchedCase.category
  const latencySec = Number(
    (1.1 + ((originalInput.length % 7) * 0.1)).toFixed(1),
  )

  return {
    originalInput,
    redactedInput,
    piiReplacements,
    matchedCaseCode: classified.matchedCase.code,
    matchedCaseTitle: classified.matchedCase.title,
    category: caseCategory,
    response: classified.response,
    guardrailStatus: classified.guardrailStatus,
    guardrailNote: classified.guardrailNote,
    escalationTriggered: classified.escalationTriggered,
    latencySec,
  }
}

export async function listAuditLogs(): Promise<PortalAuditLogItem[]> {
  if (!(await probeApiAvailability())) {
    return []
  }

  return requestJson<PortalAuditLogItem[]>('/api/v1/portal/audit', {
    method: 'GET',
  })
}

export async function opsListOrganizations(): Promise<OpsOrganizationSummary[]> {
  if (!(await probeApiAvailability())) {
    throw new Error(BACKEND_REQUIRED_ERROR)
  }

  return requestJson<OpsOrganizationSummary[]>('/api/v1/ops/organizations', {
    method: 'GET',
  })
}

export async function opsCreateOrganization(
  payload: OpsCreateOrgPayload,
): Promise<OpsOrganizationSummary> {
  if (!(await probeApiAvailability())) {
    throw new Error(BACKEND_REQUIRED_ERROR)
  }

  return requestJson<OpsOrganizationSummary>('/api/v1/ops/organizations', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function opsImportAgentConfig(
  orgId: string,
  payload: OpsImportConfigPayload,
): Promise<{
  agentId: string
  version: string
  casesCount: number
  connectionsCount: number
}> {
  if (!(await probeApiAvailability())) {
    throw new Error(BACKEND_REQUIRED_ERROR)
  }

  return requestJson<{
    agentId: string
    version: string
    casesCount: number
    connectionsCount: number
  }>(`/api/v1/ops/organizations/${encodeURIComponent(orgId)}/import-config`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function opsCreateInvite(
  orgId: string,
  payload: OpsInvitePayload,
): Promise<OpsInviteResponse> {
  if (!(await probeApiAvailability())) {
    throw new Error(BACKEND_REQUIRED_ERROR)
  }

  return requestJson<OpsInviteResponse>(
    `/api/v1/ops/organizations/${encodeURIComponent(orgId)}/invites`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  )
}
