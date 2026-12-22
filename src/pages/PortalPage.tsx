import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Link, useNavigate } from 'react-router-dom'
import { BrandLogo } from '../components/layout/BrandLogo'
import { DialogsTab } from '../components/portal/DialogsTab'
import { OverviewTab } from '../components/portal/OverviewTab'
import { PORTAL_PROFILE_LIST } from '../data/portal'
import { useLenis } from '../hooks/useLenis'
import {
  getAgentOverview,
  getPortalSession,
  listDialogs,
  listFeedback,
  logoutPortal,
  resolveApproval,
  resumeDialogAi,
  submitMessageFeedback,
  switchDemoProfile,
  toggleAgentStatus,
} from '../services/portalApi'
import type {
  AgentRuntimeStatus,
  ApprovalResolution,
  FeedbackIssueType,
  PortalAgentOverview,
  PortalDialog,
  PortalFeedbackItem,
  PortalProfileId,
  PortalSession,
  PortalTabId,
} from '../types/portal'

const PROFILE_SWITCH_LABELS: Record<PortalProfileId, string> = {
  'sales-b2b': 'Продажи B2B',
  'support-ru': 'Поддержка',
}

export function PortalPage() {
  useLenis(true)
  const navigate = useNavigate()
  const showDemoSwitcher =
    (import.meta.env as Record<string, string | undefined>)
      .VITE_PORTAL_DEMO_SWITCHER !== 'false'

  const [loading, setLoading] = useState(true)
  const [session, setSession] = useState<PortalSession | null>(null)
  const [overview, setOverview] = useState<PortalAgentOverview | null>(null)
  const [dialogs, setDialogs] = useState<PortalDialog[]>([])
  const [feedbackItems, setFeedbackItems] = useState<PortalFeedbackItem[]>([])

  const [activeTab, setActiveTab] = useState<PortalTabId>('overview')
  const [focusedDialogId, setFocusedDialogId] = useState<string | null>(null)
  const [isTogglingStatus, setIsTogglingStatus] = useState(false)
  const [switchingProfile, setSwitchingProfile] = useState(false)

  const mountedRef = useRef(true)
  const loadSeqRef = useRef(0)

  const loadBundle = useCallback(async (profileId: PortalProfileId) => {
    const seq = ++loadSeqRef.current
    const [nextOverview, nextDialogs, nextFeedback] = await Promise.all([
      getAgentOverview(profileId),
      listDialogs(profileId),
      listFeedback(profileId),
    ])

    if (!mountedRef.current || loadSeqRef.current !== seq) {
      return
    }

    setOverview(nextOverview)
    setDialogs(nextDialogs)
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

  const awaitingDialogs = useMemo(
    () => dialogs.filter((d) => d.status === 'awaiting_approval'),
    [dialogs],
  )

  const awaitingCount = awaitingDialogs.length

  const canControl = session?.role !== 'client_viewer'

  async function handleSwitchProfile(profileId: PortalProfileId) {
    if (
      !session ||
      switchingProfile ||
      profileId === session.activeProfileId ||
      (session.role !== 'suntra_admin' && !session.isDemo)
    ) {
      return
    }
    setSwitchingProfile(true)
    try {
      const updatedSession = await switchDemoProfile(profileId)
      if (!mountedRef.current) return
      setSession(updatedSession)
      setFocusedDialogId(null)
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
    if (!session || isTogglingStatus || !canControl) return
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
    if (!session || !canControl) return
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

  async function handleResumeAi(dialogId: string) {
    if (!session || !canControl) return
    const updatedDialog = await resumeDialogAi(
      session.activeProfileId,
      dialogId,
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

  const handleOpenDialog = useCallback((dialogId: string) => {
    setFocusedDialogId(dialogId)
    setActiveTab('dialogs')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  const handleOpenAllDialogs = useCallback(() => {
    setFocusedDialogId(null)
    setActiveTab('dialogs')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  const handleClearFocusedDialog = useCallback(() => {
    setFocusedDialogId(null)
  }, [])

  if (loading || !session || !overview) {
    return (
      <div className="cab-fullscreen-loading">
        <span className="mono">Загрузка кабинета...</span>
      </div>
    )
  }

  return (
    <div className="cab-shell">
      <a href="#main-content" className="skip-link">
        Перейти к основному контенту
      </a>

      <header className="cab-header">
        <div className="cab-header-inner">
          <div className="cab-header-left">
            <Link
              to="/"
              className="cab-brand-link"
              aria-label="Suntra — перейти на сайт"
            >
              <BrandLogo />
            </Link>
            <span className="cab-header-divider" aria-hidden="true" />
            <span className="cab-header-org">{overview.organizationName}</span>
          </div>

          <nav
            className="cab-nav"
            role="tablist"
            aria-label="Разделы кабинета"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'overview'}
              className={
                activeTab === 'overview'
                  ? 'cab-nav-btn cab-nav-btn--active'
                  : 'cab-nav-btn'
              }
              onClick={() => setActiveTab('overview')}
            >
              Обзор
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'dialogs'}
              className={
                activeTab === 'dialogs'
                  ? 'cab-nav-btn cab-nav-btn--active'
                  : 'cab-nav-btn'
              }
              onClick={() => setActiveTab('dialogs')}
            >
              <span>Диалоги</span>
              {awaitingCount > 0 && (
                <span className="cab-nav-count mono">{awaitingCount}</span>
              )}
            </button>
          </nav>

          <div className="cab-header-right">
            {showDemoSwitcher &&
              (session.isDemo || session.role === 'suntra_admin') && (
                <div
                  className="cab-profile-switch"
                  role="group"
                  aria-label="Переключение профиля"
                >
                  {PORTAL_PROFILE_LIST.map((profile) => {
                    const isActive = profile.id === session.activeProfileId
                    return (
                      <button
                        key={profile.id}
                        type="button"
                        className={
                          isActive
                            ? 'cab-profile-btn cab-profile-btn--active'
                            : 'cab-profile-btn'
                        }
                        aria-pressed={isActive}
                        disabled={switchingProfile}
                        onClick={() => void handleSwitchProfile(profile.id)}
                      >
                        {PROFILE_SWITCH_LABELS[profile.id]}
                      </button>
                    )
                  })}
                </div>
              )}

            {session.role === 'suntra_admin' && (
              <Link to="/ops" className="cab-header-link">
                Ops →
              </Link>
            )}

            <button
              type="button"
              className="cab-header-link"
              onClick={() => void handleLogout()}
            >
              Выйти
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" className="cab-main">
        <div className="cab-container">
          <AnimatePresence mode="wait" initial={false}>
            {activeTab === 'overview' ? (
              <motion.div
                key="overview"
                role="tabpanel"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              >
                <OverviewTab
                  overview={overview}
                  awaitingDialogs={awaitingDialogs}
                  canControl={canControl}
                  isTogglingStatus={isTogglingStatus}
                  onToggleStatus={handleToggleStatus}
                  onOpenDialog={handleOpenDialog}
                  onOpenAllDialogs={handleOpenAllDialogs}
                />
              </motion.div>
            ) : (
              <motion.div
                key="dialogs"
                role="tabpanel"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              >
                <DialogsTab
                  dialogs={dialogs}
                  feedbackItems={feedbackItems}
                  canControl={canControl}
                  focusedDialogId={focusedDialogId}
                  onClearFocusedDialog={handleClearFocusedDialog}
                  onResolveApproval={handleResolveApproval}
                  onResumeAi={handleResumeAi}
                  onSubmitFeedback={handleSubmitFeedback}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
    </div>
  )
}
