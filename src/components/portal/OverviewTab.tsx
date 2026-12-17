import { useEffect, useState } from 'react'
import type {
  AgentRuntimeStatus,
  KpiPeriod,
  PortalAgentOverview,
  PortalDialog,
  PortalPrivacyStatus,
} from '../../types/portal'

export type OverviewTabProps = {
  overview: PortalAgentOverview
  awaitingDialogs: PortalDialog[]
  canControl: boolean
  isTogglingStatus: boolean
  onToggleStatus: (nextStatus: AgentRuntimeStatus) => Promise<void>
  onOpenDialog: (dialogId: string) => void
  onOpenAllDialogs: () => void
}

const PERIOD_OPTIONS: { id: KpiPeriod; label: string }[] = [
  { id: '7d', label: '7 дней' },
  { id: '30d', label: '30 дней' },
]

function buildPrivacyLine(privacy: PortalPrivacyStatus): string {
  const parts = [
    `Данные: ${privacy.storageRegion}`,
    privacy.aiTrainingDisabled ? 'без обучения ИИ' : null,
    privacy.piiShieldEnabled ? 'защита персональных данных' : null,
  ].filter(Boolean)
  return parts.join(' · ')
}

function sanitizeLabel(text: string): string {
  return text
    .replace(/\bРежим HITL\b/gi, 'Согласование с менеджером')
    .replace(/\bCritical Gate\b/gi, 'обязательное согласование')
    .replace(/\bHITL\b/gi, 'ручное согласование')
    .replace(/\s*\((?:Read-Only|Read-Write)\)/gi, '')
    .trim()
}

export function OverviewTab({
  overview,
  awaitingDialogs,
  canControl,
  isTogglingStatus,
  onToggleStatus,
  onOpenDialog,
  onOpenAllDialogs,
}: OverviewTabProps) {
  const [period, setPeriod] = useState<KpiPeriod>('7d')
  const [confirmingPause, setConfirmingPause] = useState(false)

  useEffect(() => {
    setConfirmingPause(false)
  }, [overview.profileId, overview.status])

  useEffect(() => {
    if (!confirmingPause) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setConfirmingPause(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [confirmingPause])

  const isActive = overview.status === 'active'
  const kpi = overview.kpi[period]
  const privacyLine = buildPrivacyLine(overview.privacy)

  const kpiCards = [
    { label: 'Диалогов', value: String(kpi.dialogsTotal) },
    { label: 'Решено ИИ', value: `${kpi.resolvedByAiPct}%` },
    { label: 'Передано менеджеру', value: String(kpi.escalationsCount) },
    { label: 'Среднее время ответа', value: `${kpi.medianResponseSec} с` },
  ]

  async function handleConfirmPause() {
    await onToggleStatus('paused')
    setConfirmingPause(false)
  }

  return (
    <div className="cab-overview">
      {/* 1. Статус агента */}
      <section className="cab-hero" aria-label="Статус агента">
        <div className="cab-hero-top">
          <div className="cab-hero-main">
            <div className="cab-hero-status-row">
              <span className="cab-status-indicator">
                <span
                  className={
                    isActive
                      ? 'cab-dot cab-dot--active'
                      : 'cab-dot cab-dot--paused'
                  }
                  aria-hidden="true"
                />
                {isActive ? 'Работает' : 'На паузе'}
              </span>
            </div>
            <h1 className="cab-hero-title">{overview.agentName}</h1>
            <p className="cab-hero-privacy">{privacyLine}</p>
          </div>

          {canControl && (
            <div className="cab-hero-actions">
              {isActive ? (
                confirmingPause ? (
                  <div
                    className="cab-confirm-bar"
                    role="region"
                    aria-label="Подтверждение паузы"
                  >
                    <span className="cab-confirm-text">
                      Новые сообщения не будут обрабатываться ИИ
                    </span>
                    <div className="cab-confirm-buttons">
                      <button
                        type="button"
                        className="cab-btn-primary cab-btn-sm"
                        disabled={isTogglingStatus}
                        aria-busy={isTogglingStatus}
                        onClick={() => void handleConfirmPause()}
                      >
                        Да, на паузу
                      </button>
                      <button
                        type="button"
                        className="cab-btn-ghost cab-btn-sm"
                        disabled={isTogglingStatus}
                        onClick={() => setConfirmingPause(false)}
                      >
                        Отмена
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="cab-btn-ghost"
                    disabled={isTogglingStatus}
                    onClick={() => setConfirmingPause(true)}
                  >
                    Поставить на паузу
                  </button>
                )
              ) : (
                <button
                  type="button"
                  className="cab-btn-primary"
                  disabled={isTogglingStatus}
                  aria-busy={isTogglingStatus}
                  onClick={() => void onToggleStatus('active')}
                >
                  Возобновить работу
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 2. Срочные согласования */}
      {awaitingDialogs.length > 0 && (
        <section className="cab-attention" aria-label="Требует решения">
          <div className="cab-attention-head">
            <div className="cab-attention-title-wrap">
              <span className="cab-eyebrow">Требует решения</span>
              <span className="cab-count-pill mono">
                {awaitingDialogs.length}
              </span>
            </div>
            <button
              type="button"
              className="cab-text-link"
              onClick={onOpenAllDialogs}
            >
              Все диалоги →
            </button>
          </div>

          <div className="cab-attention-list">
            {awaitingDialogs.map((dialog) => (
              <button
                key={dialog.id}
                type="button"
                className="cab-attention-row"
                onClick={() => onOpenDialog(dialog.id)}
              >
                <div className="cab-attention-info">
                  <div className="cab-attention-meta">
                    <span className="cab-attention-contact">
                      {dialog.contactName}
                    </span>
                    <span className="cab-attention-sep" aria-hidden="true">
                      ·
                    </span>
                    <span className="cab-attention-channel">
                      {dialog.channel}
                    </span>
                    <span className="cab-attention-sep" aria-hidden="true">
                      ·
                    </span>
                    <span className="cab-attention-time mono">
                      {dialog.updatedAt}
                    </span>
                  </div>
                  <p className="cab-attention-summary">
                    {dialog.summary || dialog.preview}
                  </p>
                </div>
                <span className="cab-attention-open">Открыть →</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 3. Показатели */}
      <section className="cab-kpi-section" aria-label="Показатели">
        <div className="cab-section-bar">
          <h2 className="cab-section-title">Показатели</h2>
          <div className="cab-period-switch" role="group" aria-label="Период">
            {PERIOD_OPTIONS.map((opt) => {
              const selected = period === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={
                    selected
                      ? 'cab-period-btn cab-period-btn--active'
                      : 'cab-period-btn'
                  }
                  aria-pressed={selected}
                  onClick={() => setPeriod(opt.id)}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="cab-kpi-grid">
          {kpiCards.map((item) => (
            <div key={item.label} className="cab-kpi-card">
              <div className="cab-kpi-value mono">{item.value}</div>
              <div className="cab-kpi-label">{item.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Компактный справочник */}
      <div className="cab-ref-grid">
        <section className="cab-panel">
          <h2 className="cab-panel-title">Что делает агент и ограничения</h2>
          <p className="cab-role-text">{sanitizeLabel(overview.roleSummary)}</p>

          <ul className="cab-fn-list">
            {overview.functions.map((fn) => (
              <li key={fn}>{sanitizeLabel(fn)}</li>
            ))}
          </ul>

          <div className="cab-limits-list">
            {overview.hardLimits.map((limit) => (
              <div key={limit.label} className="cab-limit-row">
                <span className="cab-limit-key">
                  {sanitizeLabel(limit.label)}
                </span>
                <span className="cab-limit-val mono">
                  {sanitizeLabel(limit.value)}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="cab-panel">
          <h2 className="cab-panel-title">Каналы и системы</h2>
          <div className="cab-conn-list">
            {overview.connections.map((conn) => {
              const isOnline = conn.status === 'online'
              return (
                <div key={conn.id} className="cab-conn-row">
                  <span className="cab-conn-name">{conn.name}</span>
                  <span
                    className={
                      isOnline
                        ? 'cab-conn-status cab-conn-status--online'
                        : 'cab-conn-status cab-conn-status--attention'
                    }
                  >
                    <span
                      className={
                        isOnline
                          ? 'cab-dot cab-dot--active'
                          : 'cab-dot cab-dot--paused'
                      }
                      aria-hidden="true"
                    />
                    {isOnline ? 'Подключён' : 'Требует внимания'}
                  </span>
                </div>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}
