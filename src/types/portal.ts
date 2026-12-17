export type PortalProfileId = 'sales-b2b' | 'support-ru'
export type PortalTabId = 'overview' | 'dialogs'
export type AgentRuntimeStatus = 'active' | 'paused'
export type KpiPeriod = '7d' | '30d'
export type DialogStatus = 'resolved' | 'escalated' | 'awaiting_approval'
export type CaseCategory = 'standard' | 'guardrail' | 'escalation'
export type FeedbackIssueType =
  | 'wrong_fact'
  | 'wrong_tone'
  | 'missed_case'
  | 'should_escalate'
  | 'other'
export type ApprovalResolution = 'approved' | 'taken_over'

export type PortalUserRole =
  | 'client_owner'
  | 'client_operator'
  | 'client_viewer'
  | 'suntra_admin'

export type PortalSession = {
  authenticated: boolean
  email: string
  userName: string
  roleLabel: string
  role?: PortalUserRole
  organizationId?: string
  organizationName: string
  contractNumber: string
  activeProfileId: PortalProfileId
  isDemo: boolean
  apiMode?: 'api' | 'mock'
}

export type PortalPrivacyStatus = {
  storageRegion: string
  aiTrainingDisabled: boolean
  piiShieldEnabled: boolean
  contourLabel: string
  llmPolicyNote: string
}

export type PortalKpiMetrics = {
  dialogsTotal: number
  resolvedByAiPct: number
  escalationsCount: number
  medianResponseSec: number
}

export type PortalChannelIntegration = {
  id: string
  name: string
  kind: 'channel' | 'integration'
  protocol: string
  status: 'online' | 'degraded'
  accessMode: 'read-only' | 'read-write'
}

export type PortalAgentOverview = {
  profileId: PortalProfileId
  profileShortLabel: string
  profileTagline: string
  organizationName: string
  contractNumber: string
  agentName: string
  version: string
  status: AgentRuntimeStatus
  privacy: PortalPrivacyStatus
  kpi: Record<KpiPeriod, PortalKpiMetrics>
  roleSummary: string
  functions: string[]
  hardLimits: { label: string; value: string }[]
  connections: PortalChannelIntegration[]
}

export type GuardrailCheck = {
  rule: string
  status: 'ok' | 'blocked'
  detail: string
}

export type ToolCallTrace = {
  system: string
  action: string
  accessMode: 'read-only' | 'read-write'
  result: string
}

export type MessageXRayTrace = {
  caseCode: string
  caseTitle: string
  appliedRule: string
  latencySec: number
  piiMaskedCount: number
  ragSources: string[]
  toolCalls: ToolCallTrace[]
  guardrails: GuardrailCheck[]
  modelTierLabel: string
}

export type PortalFeedbackItem = {
  id: string
  dialogId: string
  messageId: string
  issueType: FeedbackIssueType
  comment: string
  createdAt: string
}

export type PortalMessage = {
  id: string
  role: 'client' | 'agent' | 'operator' | 'system'
  author: string
  timestamp: string
  content: string
  /** Exact text sent to LLM after PII-shield redaction (e.g. [PERSON_1], [PHONE_1]) */
  redactedContent?: string
  trace?: MessageXRayTrace
  approvalState?: 'pending' | 'approved' | 'taken_over'
}

export type PortalDialog = {
  id: string
  profileId: PortalProfileId
  channel: string
  contactName: string
  contactMeta: string
  status: DialogStatus
  primaryCaseCode: string
  primaryCaseTitle: string
  updatedAt: string
  preview: string
  summary?: string
  messages: PortalMessage[]
}

export type PortalCase = {
  id: string
  profileId: PortalProfileId
  code: string
  title: string
  category: CaseCategory
  trigger: string
  responseAlgorithm: string
  escalationRule: string
  hitCount: number
  samplePrompts: string[]
}

export type SandboxTestResult = {
  originalInput: string
  redactedInput: string
  piiReplacements: { original: string; token: string }[]
  matchedCaseCode: string
  matchedCaseTitle: string
  category: CaseCategory
  response: string
  guardrailStatus: 'ok' | 'blocked'
  guardrailNote: string
  escalationTriggered: boolean
  latencySec: number
}

export type PortalDataBundle = {
  overview: PortalAgentOverview
  dialogs: PortalDialog[]
  cases: PortalCase[]
}

export type PortalAuditLogItem = {
  id: string
  actorType: string
  actorId: string
  action: string
  targetId: string | null
  ipAddress: string | null
  createdAt: string
  metadata: Record<string, unknown>
}

export type OpsOrganizationSummary = {
  id: string
  slug: string
  name: string
  inn: string
  contractNumber: string
  contractStatus: string
  contourType: string
  monthlyTokenLimit: number
  logRetentionDays: number
  agentName: string | null
  agentVersion: string | null
  agentStatus: string | null
  usersCount: number
  casesCount: number
  dialogsCount: number
}

export type OpsCreateOrgPayload = {
  name: string
  inn: string
  contractNumber: string
  contourType: 'cloud-ru-152' | 'cloud-ru-strict' | 'dedicated-vpc' | 'on-premise'
  logRetentionDays: 30 | 90 | 365
  agentName: string
}

export type OpsImportConfigPayload = {
  agentName?: string
  version?: string
  changelog?: string
  config: Record<string, unknown>
}

export type OpsInvitePayload = {
  email: string
  fullName: string
  role: 'client_owner' | 'client_operator' | 'client_viewer'
}

export type OpsInviteResponse = {
  inviteId: string
  email: string
  role: string
  token: string
  invitePath: string
  expiresAt: string
}
