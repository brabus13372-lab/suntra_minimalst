export type PortalProfileId = 'sales-b2b' | 'support-ru'
export type PortalTabId = 'agent' | 'dialogs' | 'cases'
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

export type PortalSession = {
  authenticated: boolean
  email: string
  userName: string
  roleLabel: string
  organizationName: string
  contractNumber: string
  activeProfileId: PortalProfileId
  isDemo: boolean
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
