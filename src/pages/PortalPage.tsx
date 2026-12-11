import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PageShell } from '../components/layout/PageShell'
import { AgentTab } from '../components/portal/AgentTab'
import { CasesTab } from '../components/portal/CasesTab'
import { DialogsTab } from '../components/portal/DialogsTab'
import { PORTAL_PROFILE_LIST } from '../data/portal'
import {
  getAgentOverview,
  getPortalSession,
  listCases,
  listDialogs,
  listFeedback,
  logoutPortal,
  resolveApproval,
  runSandboxTest,
  submitMessageFeedback,
  switchDemoProfile,
  toggleAgentStatus,
} from '../services/portalApi'
import type {
  AgentRuntimeStatus,
  ApprovalResolution,
  FeedbackIssueType,
  PortalAgentOverview,
  PortalCase,
  PortalDialog,
  PortalFeedbackItem,
  PortalProfileId,
  PortalSession,
  PortalTabId,
} from '../types/portal'

export function PortalPage() {
  const navigate = useNavigate()
  const showDemoSwitcher =
    (import.meta.env as Record<string, string | undefined>)
      .VITE_PORTAL_DEMO_SWITCHER !== 'false'

  const [loading, setLoading] = useState(true)
  const [session, setSession] = useState<PortalSession | null>(null)
  const [overview, setOverview] = useState<PortalAgentOverview | null>(null)
  const [dialogs, setDialogs] = useState<PortalDialog[]>([])
  const [cases, setCases] = useState<PortalCase[]>([])
  const [feedbackItems, setFeedbackItems] = useState<PortalFeedbackItem[]>([])

  const [activeTab, setActiveTab] = useState<PortalTabId>('agent')
  const [caseFilter, setCaseFilter] = useState<string>('all')
  const [isTogglingStatus, setIsTogglingStatus] = useState(false)
  const [switchingProfile, setSwitchingProfile] = useState(false)

  const mountedRef = useRef(true)
  const loadSeqRef = useRef(0)

  const loadBundle = useCallback(async (profileId: PortalProfileId) => {
    const seq = ++loadSeqRef.current
    const [nextOverview, nextDialogs, nextCases, nextFeedback] =
      await Promise.all([
        getAgentOverview(profileId),
        listDialogs(profileId),
        listCases(profileId),
        listFeedback(profileId),
      ])

    if (!mountedRef.current || loadSeqRef.current !== seq) {
      return
    }

    setOverview(nextOverview)
    setDialogs(nextDialogs)
    setCases(nextCases)
    setFeedbackItems(nextFeedback)
  }, [])

  useEffect(() => {
    mountedRef.current = true
    void (async () => {
      try {
        const currentSession = await getPortalSession()
        if (!mountedRef.current) return
        if (!currentSession?.authenticated) {
          navigate('/portal/login', { replace: true })
          return
        }
        setSession(currentSession)
        await loadBundle(currentSession.activeProfileId)
      } finally {
        if (mountedRef.current) {
          setLoading(false)
        }
      }
    })()

    return () => {
      mountedRef.current = false
    }
  }, [loadBundle, navigate])

  const awaitingCount = useMemo(
    () => dialogs.filter((d) => d.status === 'awaiting_approval').length,
    [dialogs],
  )

  const dialogCountByCase = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const dialog of dialogs) {
      counts[dialog.primaryCaseCode] =
        (counts[dialog.primaryCaseCode] ?? 0) + 1
    }
    return counts
  }, [dialogs])

  async function handleSwitchProfile(profileId: PortalProfileId) {
    if (!session || switchingProfile || profileId === session.activeProfileId) {
      return
    }
    setSwitchingProfile(true)
    try {
      const updatedSession = await switchDemoProfile(profileId)
      if (!mountedRef.current) return
      setSession(updatedSession)
      setCaseFilter('all')
      await loadBundle(updatedSession.activeProfileId)
    } finally {
      if (mountedRef.current) {
        setSwitchingProfile(false)
      }
    }
  }

  async function handleLogout() {
    await logoutPortal()
    navigate('/portal/login', { replace: true })
  }

  async function handleToggleStatus(nextStatus: AgentRuntimeStatus) {
    if (!session || isTogglingStatus) return
    setIsTogglingStatus(true)
    try {
      const updatedOverview = await toggleAgentStatus(
        session.activeProfileId,
        nextStatus,
      )
      if (mountedRef.current) {
        setOverview(updatedOverview)
      }
    } finally {
      if (mountedRef.current) {
        setIsTogglingStatus(false)
      }
    }
  }

  async function handleResolveApproval(
    dialogId: string,
    messageId: string,
    resolution: ApprovalResolution,
  ) {
    if (!session) return
    const updatedDialog = await resolveApproval(
      session.activeProfileId,
      dialogId,
      messageId,
      resolution,
    )
    if (mountedRef.current) {
      setDialogs((prev) =>
        prev.map((d) => (d.id === updatedDialog.id ? updatedDialog : d)),
      )
    }
  }

  async function handleSubmitFeedback(payload: {
    dialogId: string
    messageId: string
    issueType: FeedbackIssueType
    comment: string
  }) {
    if (!session) return
    const created = await submitMessageFeedback(
      session.activeProfileId,
      payload,
    )
    if (mountedRef.current) {
      setFeedbackItems((prev) => [created, ...prev])
    }
  }

  function handleOpenCaseDialogs(caseCode: string) {
    setCaseFilter(caseCode)
    setActiveTab('dialogs')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function handleRunSandbox(input: string) {
    if (!session) {
      return Promise.reject(new Error('Сессия не найдена'))
    }
    return runSandboxTest(session.activeProfileId, input)
  }

  if (loading || !session || !overview) {
    return (
      <PageShell>
        <div className="cab-page">
          <div className="cab-container">
            <div className="cab-loading mono">Загрузка контура...</div>
          </div>
        </div>
      </PageShell>
    )
  }

  return (
    <PageShell>
      <div className="cab-page">
        <div className="cab-container">
          <header className="cab-topbar">
            <div className="cab-topbar-meta">
              <span className="cab-org-label mono">
                {overview.organizationName} · Договор {overview.contractNumber}
              </span>
            </div>

            <div className="cab-topbar-controls">
              {showDemoSwitcher && (
                <div
                  className="cab-demo-switcher"
                  role="group"
                  aria-label="Переключение демо-сборки"
                >
                  <span className="cab-demo-label mono">Демо:</span>
                  {PORTAL_PROFILE_LIST.map((profile) => {
                    const isActive = profile.id === session.activeProfileId
                    return (
                      <button
                        key={profile.id}
                        type="button"
                        className={
                          isActive
                            ? 'cab-demo-btn cab-demo-btn--active'
                            : 'cab-demo-btn'
                        }
                        aria-pressed={isActive}
                        disabled={switchingProfile}
                        onClick={() => void handleSwitchProfile(profile.id)}
                      >
                        {profile.shortLabel}
                      </button>
                    )
                  })}
                </div>
              )}

              <button
                type="button"
                className="cab-logout-btn"
                onClick={() => void handleLogout()}
              >
                Выйти
              </button>
            </div>
          </header>

          <div
            className="cab-tabs"
            role="tablist"
            aria-label="Разделы кабинета"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'agent'}
              className={
                activeTab === 'agent' ? 'cab-tab cab-tab--active' : 'cab-tab'
              }
              onClick={() => setActiveTab('agent')}
            >
              <span className="cab-tab-code mono">01</span>
              <span>Агент</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'dialogs'}
              className={
                activeTab === 'dialogs' ? 'cab-tab cab-tab--active' : 'cab-tab'
              }
              onClick={() => setActiveTab('dialogs')}
            >
              <span className="cab-tab-code mono">02</span>
              <span>Диалоги</span>
              {awaitingCount > 0 && (
                <span className="cab-tab-badge mono">{awaitingCount}</span>
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'cases'}
              className={
                activeTab === 'cases' ? 'cab-tab cab-tab--active' : 'cab-tab'
              }
              onClick={() => setActiveTab('cases')}
            >
              <span className="cab-tab-code mono">03</span>
              <span>Кейсы</span>
            </button>
          </div>

          <div role="tabpanel">
            {activeTab === 'agent' && (
              <AgentTab
                overview={overview}
                onToggleStatus={handleToggleStatus}
                isTogglingStatus={isTogglingStatus}
              />
            )}

            {activeTab === 'dialogs' && (
              <DialogsTab
                dialogs={dialogs}
                cases={cases}
                feedbackItems={feedbackItems}
                caseFilter={caseFilter}
                onCaseFilterChange={setCaseFilter}
                onResolveApproval={handleResolveApproval}
                onSubmitFeedback={handleSubmitFeedback}
              />
            )}

            {activeTab === 'cases' && (
              <CasesTab
                profileId={session.activeProfileId}
                cases={cases}
                dialogCountByCase={dialogCountByCase}
                onOpenCaseDialogs={handleOpenCaseDialogs}
                onRunSandbox={handleRunSandbox}
              />
            )}
          </div>
        </div>
      </div>
    </PageShell>
  )
}
