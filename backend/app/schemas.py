from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, Field


PortalProfileCode = Literal["sales-b2b", "support-ru"]
PortalUserRole = Literal["client_owner", "client_operator", "client_viewer", "suntra_admin"]
AgentRuntimeStatus = Literal["active", "paused"]
KpiPeriod = Literal["7d", "30d"]
DialogStatus = Literal["resolved", "escalated", "awaiting_approval"]
CaseCategory = Literal["standard", "guardrail", "escalation"]
FeedbackIssueType = Literal["wrong_fact", "wrong_tone", "missed_case", "should_escalate", "other"]
ApprovalResolution = Literal["approved", "taken_over"]
ContourType = Literal["cloud-ru-152", "cloud-ru-strict", "dedicated-vpc", "on-premise"]


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=320)
    password: str = Field(min_length=1, max_length=200)


class DemoLoginRequest(BaseModel):
    profileId: PortalProfileCode = "sales-b2b"


class SwitchProfileRequest(BaseModel):
    profileId: PortalProfileCode


class AcceptInviteRequest(BaseModel):
    token: str = Field(min_length=8, max_length=512)
    password: str = Field(min_length=8, max_length=200)
    fullName: str | None = Field(default=None, max_length=200)


class PortalSessionResponse(BaseModel):
    authenticated: bool
    email: str
    userName: str
    roleLabel: str
    role: PortalUserRole
    organizationId: str
    organizationName: str
    contractNumber: str
    activeProfileId: PortalProfileCode
    isDemo: bool
    apiMode: Literal["api", "mock"] = "api"


class PortalPrivacyStatus(BaseModel):
    storageRegion: str
    aiTrainingDisabled: bool
    piiShieldEnabled: bool
    contourLabel: str
    llmPolicyNote: str


class PortalKpiMetrics(BaseModel):
    dialogsTotal: int
    resolvedByAiPct: int
    escalationsCount: int
    medianResponseSec: float


class PortalChannelIntegration(BaseModel):
    id: str
    name: str
    kind: Literal["channel", "integration"]
    protocol: str
    status: Literal["online", "degraded"]
    accessMode: Literal["read-only", "read-write"]


class HardLimitItem(BaseModel):
    label: str
    value: str


class PortalAgentOverviewResponse(BaseModel):
    profileId: PortalProfileCode
    profileShortLabel: str
    profileTagline: str
    organizationName: str
    contractNumber: str
    agentName: str
    version: str
    status: AgentRuntimeStatus
    privacy: PortalPrivacyStatus
    kpi: dict[KpiPeriod, PortalKpiMetrics]
    roleSummary: str
    functions: list[str]
    hardLimits: list[HardLimitItem]
    connections: list[PortalChannelIntegration]


class ToggleAgentStatusRequest(BaseModel):
    status: AgentRuntimeStatus


class GuardrailCheckModel(BaseModel):
    rule: str
    status: Literal["ok", "blocked"]
    detail: str


class ToolCallTraceModel(BaseModel):
    system: str
    action: str
    accessMode: Literal["read-only", "read-write", "draft", "commit-blocked"]
    result: str


class MessageXRayTraceModel(BaseModel):
    caseCode: str
    caseTitle: str
    appliedRule: str
    latencySec: float
    piiMaskedCount: int
    ragSources: list[str]
    toolCalls: list[ToolCallTraceModel]
    guardrails: list[GuardrailCheckModel]
    modelTierLabel: str
    verificationStatus: Literal["passed", "corrected", "failed", "skipped"] = "skipped"
    selfCorrected: bool = False
    verificationIssues: list[str] = Field(default_factory=list)


class PortalMessageModel(BaseModel):
    id: str
    role: Literal["client", "agent", "operator", "system"]
    author: str
    timestamp: str
    content: str
    redactedContent: str | None = None
    trace: MessageXRayTraceModel | None = None
    approvalState: Literal["pending", "approved", "taken_over"] | None = None


class PortalDialogModel(BaseModel):
    id: str
    profileId: PortalProfileCode
    channel: str
    contactName: str
    contactMeta: str
    status: DialogStatus
    primaryCaseCode: str
    primaryCaseTitle: str
    updatedAt: str
    preview: str
    summary: str | None = None
    messages: list[PortalMessageModel]


class ApprovalRequest(BaseModel):
    resolution: ApprovalResolution


class FeedbackCreateRequest(BaseModel):
    dialogId: str = Field(min_length=1, max_length=128)
    messageId: str = Field(min_length=1, max_length=128)
    issueType: FeedbackIssueType
    comment: str = Field(min_length=1, max_length=2000)


class PortalFeedbackItemModel(BaseModel):
    id: str
    dialogId: str
    messageId: str
    issueType: FeedbackIssueType
    comment: str
    createdAt: str


class PortalCaseModel(BaseModel):
    id: str
    profileId: PortalProfileCode
    code: str
    title: str
    category: CaseCategory
    trigger: str
    responseAlgorithm: str
    escalationRule: str
    hitCount: int
    samplePrompts: list[str]


class SandboxTestRequest(BaseModel):
    input: str = Field(min_length=1, max_length=4000)


class PiiReplacementModel(BaseModel):
    original: str
    token: str


class SandboxTestResultModel(BaseModel):
    originalInput: str
    redactedInput: str
    piiReplacements: list[PiiReplacementModel]
    matchedCaseCode: str
    matchedCaseTitle: str
    category: CaseCategory
    response: str
    guardrailStatus: Literal["ok", "blocked"]
    guardrailNote: str
    escalationTriggered: bool
    latencySec: float
    verificationStatus: Literal["passed", "corrected", "failed", "skipped"] = "skipped"
    selfCorrected: bool = False
    verificationIssues: list[str] = Field(default_factory=list)
    toolCalls: list[ToolCallTraceModel] = Field(default_factory=list)


class PortalAuditLogItemModel(BaseModel):
    id: str
    actorType: str
    actorId: str
    action: str
    targetId: str | None = None
    ipAddress: str | None = None
    createdAt: str
    metadata: dict[str, Any]


class OpsCreateOrgRequest(BaseModel):
    name: str = Field(min_length=2, max_length=240)
    inn: str = Field(min_length=10, max_length=12)
    contractNumber: str = Field(min_length=2, max_length=120)
    contourType: ContourType = "cloud-ru-152"
    logRetentionDays: Literal[30, 90, 365] = 90
    agentName: str = Field(min_length=2, max_length=160)


class OpsOrganizationSummaryModel(BaseModel):
    id: str
    slug: str
    name: str
    inn: str
    contractNumber: str
    contractStatus: str
    contourType: str
    monthlyTokenLimit: int
    logRetentionDays: int
    agentName: str | None = None
    agentVersion: str | None = None
    agentStatus: str | None = None
    usersCount: int
    casesCount: int
    dialogsCount: int


class OpsImportConfigRequest(BaseModel):
    agentName: str | None = Field(default=None, max_length=160)
    version: str | None = Field(default=None, max_length=32)
    changelog: str | None = Field(default=None, max_length=500)
    config: dict[str, Any]


class OpsImportConfigResponse(BaseModel):
    agentId: str
    version: str
    casesCount: int
    connectionsCount: int


class OpsInviteCreateRequest(BaseModel):
    email: str = Field(min_length=3, max_length=320)
    fullName: str = Field(min_length=2, max_length=200)
    role: Literal["client_owner", "client_operator", "client_viewer"] = "client_operator"


class OpsInviteResponseModel(BaseModel):
    inviteId: str
    email: str
    role: str
    token: str
    invitePath: str
    expiresAt: str


class TelegramChannelConfigRequest(BaseModel):
    botToken: str = Field(min_length=8, max_length=256)
    webhookSecret: str = Field(min_length=8, max_length=256)
    botUsername: str | None = Field(default=None, max_length=128)


class TelegramChannelConfigResponse(BaseModel):
    connectionId: str
    agentId: str
    webhookPath: str
    status: str


class TelegramWebhookResponse(BaseModel):
    status: Literal[
        "ok",
        "duplicate",
        "paused",
        "rate_limited",
        "awaiting_approval",
        "human_takeover",
        "ignored",
    ]
    conversationId: str | None = None
    messageId: str | None = None
    matchedCaseCode: str | None = None
    guardrailStatus: Literal["ok", "blocked"] | None = None
    piiMaskedCount: int = 0
    replyText: str | None = None
    outboundSent: bool = False


class KnowledgeDocumentUploadRequest(BaseModel):
    sourceName: str = Field(min_length=1, max_length=200)
    content: str = Field(min_length=1, max_length=200_000)
    replaceExisting: bool = True


class KnowledgeDocumentSummaryModel(BaseModel):
    sourceName: str
    chunksCount: int
    updatedAt: str


class KnowledgeUploadResponseModel(BaseModel):
    sourceName: str
    chunksInserted: int
