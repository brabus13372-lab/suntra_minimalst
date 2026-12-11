import { useState } from 'react'
import type {
  AgentRuntimeStatus,
  KpiPeriod,
  PortalAgentOverview,
} from '../../types/portal'

export type AgentTabProps = {
  overview: PortalAgentOverview
  onToggleStatus: (nextStatus: AgentRuntimeStatus) => Promise<void>
  isTogglingStatus: boolean
}

const PERIOD_OPTIONS: { id: KpiPeriod; label: string }[] = [
  { id: '7d', label: '7д' },
  { id: '30d', label: '30д' },
]

export function AgentTab({
  overview,
  onToggleStatus,
  isTogglingStatus,
}: AgentTabProps) {
  const [period, setPeriod] = useState<KpiPeriod>('7d')

  const isActive = overview.status === 'active'
  const nextStatus: AgentRuntimeStatus = isActive ? 'paused' : 'active'
  const kpi = overview.kpi[period]

  const kpiCards = [
    { label: 'Диалоги', value: String(kpi.dialogsTotal) },
    { label: 'Решено ИИ', value: `${kpi.resolvedByAiPct}%` },
    { label: 'Эскалации', value: String(kpi.escalationsCount) },
    { label: 'Медиана ответа', value: `${kpi.medianResponseSec} с` },
  ]

  return (
    <div className="cab-agent-tab">
      <section className="cab-status-bar" aria-label="Статус агента">
        <div className="cab-status-left">
          <div className="cab-agent-title-row">
            <h2 className="cab-agent-name">{overview.agentName}</h2>
            <span className="cab-version-tag mono">{overview.version}</span>
            <span className="cab-status-pill">
              <span
                className={
                  isActive
                    ? 'cab-status-dot cab-status-dot--active'
                    : 'cab-status-dot cab-status-dot--paused'
                }
                aria-hidden="true"
              />
              {isActive ? 'Активен' : 'На паузе'}
            </span>
          </div>
          <p className="cab-privacy-strip mono">{overview.privacy.llmPolicyNote}</p>
        </div>

        <div className="cab-status-right">
          <button
            type="button"
            className={isActive ? 'cab-btn-danger' : 'cab-btn-primary'}
            disabled={isTogglingStatus}
            aria-busy={isTogglingStatus}
            onClick={() => void onToggleStatus(nextStatus)}
          >
            {isActive ? 'Поставить на паузу' : 'Возобновить агента'}
          </button>
        </div>
      </section>

      <section className="cab-kpi-section" aria-label="Показатели работы">
        <div className="cab-section-bar">
          <h3 className="cab-section-title">Показатели работы</h3>
          <div className="cab-period-switch" role="group" aria-label="Период KPI">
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

      <div className="cab-spec-grid">
        <section className="cab-panel">
          <h3 className="cab-panel-title">Задачи и ограничения</h3>
          <p className="cab-role-text">{overview.roleSummary}</p>

          <ul className="cab-fn-list">
            {overview.functions.map((fn) => (
              <li key={fn}>{fn}</li>
            ))}
          </ul>

          <div className="cab-limits-list">
            {overview.hardLimits.map((limit) => (
              <div key={limit.label} className="cab-limit-row">
                <span className="cab-limit-key">{limit.label}</span>
                <span className="cab-limit-val mono">{limit.value}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="cab-panel">
          <h3 className="cab-panel-title">Каналы и интеграции</h3>
          <div className="cab-conn-table">
            {overview.connections.map((conn) => (
              <div key={conn.id} className="cab-conn-row">
                <span className="cab-conn-name">{conn.name}</span>
                <span className="cab-conn-proto mono">{conn.protocol}</span>
                <span className="cab-conn-status">
                  <span
                    className={
                      conn.status === 'online'
                        ? 'cab-badge cab-badge--ok'
                        : 'cab-badge cab-badge--warn'
                    }
                  >
                    {conn.status === 'online' ? 'Online' : 'Degraded'}
                  </span>
                </span>
                <span
                  className={
                    conn.accessMode === 'read-only'
                      ? 'cab-badge cab-badge--muted'
                      : 'cab-badge cab-badge--dark'
                  }
                >
                  {conn.accessMode === 'read-only' ? 'Read-Only' : 'Read-Write'}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
