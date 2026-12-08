import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { motion } from 'framer-motion'
import {
  FLOW_NODES,
  buildArchitectureSpecJson,
  generateSimulationTrace,
  type AgentConfig,
  type ArchitecturePassportData,
  type FlowNodeId,
  type SimulationVariant,
} from '../../data/constructor'

const SCENARIO_BUTTONS: { id: SimulationVariant; label: string }[] = [
  { id: 'standard', label: 'Обычный клиент' },
  { id: 'guardrail', label: 'Скидка 25%' },
  { id: 'complex', label: 'Сложный вопрос' },
]

export function ConstructorSimulation({
  config,
  passport,
  onJumpToSection,
  onOpenDrawer,
  onLaunch,
}: {
  config: AgentConfig
  passport: ArchitecturePassportData
  onJumpToSection: (node: FlowNodeId) => void
  onOpenDrawer: (tab: 'launch' | 'brief' | 'json') => void
  onLaunch: () => void
}) {
  const [variant, setVariant] = useState<SimulationVariant>('standard')
  const [customDraft, setCustomDraft] = useState('')
  const [activeCustomText, setActiveCustomText] = useState('')
  const [showTechLogs, setShowTechLogs] = useState(false)
  const [viewMode, setViewMode] = useState<'dialogue' | 'json'>('dialogue')
  const [draftApproved, setDraftApproved] = useState(false)
  const [runKey, setRunKey] = useState(0)
  const [visibleCount, setVisibleCount] = useState(1)

  const isExpert = config.mode === 'expert'
  const logsVisible = showTechLogs || isExpert

  useEffect(() => {
    if (!isExpert && viewMode === 'json') {
      setViewMode('dialogue')
    }
  }, [isExpert, viewMode])

  const trace = useMemo(
    () => generateSimulationTrace(config, variant, activeCustomText || undefined),
    [config, variant, activeCustomText],
  )

  const liveJson = useMemo(
    () => (viewMode === 'json' ? buildArchitectureSpecJson(config, passport) : ''),
    [config, passport, viewMode],
  )

  const configSignature = useMemo(
    () =>
      [
        config.mode,
        config.channels.join(','),
        config.intelligence.rolePreset,
        config.intelligence.customRole,
        config.intelligence.toneOfVoice,
        config.intelligence.ragSources.join(','),
        config.intelligence.memoryDepth,
        config.intelligence.llmClass,
        config.intelligence.voiceEngine,
        config.intelligence.indexSync,
        config.intelligence.isPromptCustomized ? config.intelligence.systemPrompt : '',
        config.integrations.map((id) => `${id}:${config.integrationAccess[id] ?? ''}`).join(','),
        config.customConnectors
          .map((c) => `${c.name}:${c.protocol}:${c.accessMode}:${c.authType}`)
          .join(','),
        config.security.maxDiscountPct,
        config.security.approvalThreshold,
        config.security.deploymentContour,
        config.security.hitlMode,
        config.security.escalationSla,
        config.security.escalationTriggers.join(','),
        config.security.accessPolicy,
        config.security.auditLogs ? config.security.logRetentionDays : 'off',
        variant,
        activeCustomText,
      ].join('|'),
    [config, variant, activeCustomText],
  )

  const totalSteps = trace.steps.length

  useEffect(() => {
    setDraftApproved(false)
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      setVisibleCount(totalSteps)
      return
    }

    setVisibleCount(1)
    let step = 1
    const timer = window.setInterval(() => {
      step += 1
      setVisibleCount(step)
      if (step >= totalSteps) {
        window.clearInterval(timer)
      }
    }, 420)

    return () => window.clearInterval(timer)
  }, [configSignature, runKey, totalSteps])

  const isComplete = visibleCount >= totalSteps
  const incomingStep = trace.steps[0]
  const actionSteps = trace.steps.slice(1, 4)
  const visibleActionCount = Math.max(0, Math.min(actionSteps.length, visibleCount - 1))
  const replyStep = trace.steps[4]
  const replyVisible = visibleCount >= 5
  const currentStepIdx = Math.min(visibleCount - 1, FLOW_NODES.length - 1)

  const handleSelectScenario = (next: SimulationVariant) => {
    setVariant(next)
    setActiveCustomText('')
    setRunKey((k) => k + 1)
  }

  const handleSendCustom = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const text = customDraft.trim()
    if (!text) return
    setActiveCustomText(text)
    setCustomDraft('')
    setRunKey((k) => k + 1)
  }

  const contourShort =
    config.security.deploymentContour === 'on-premise'
      ? 'On-premise'
      : config.security.deploymentContour === 'dedicated-vpc'
        ? 'VPC'
        : '152-ФЗ'

  return (
    <aside id="ctor-runtime" className="rt-shell" aria-label="Живой рантайм агента">
      {/* 5-step minimal live pipeline */}
      <div className="rt-steps" role="navigation" aria-label="Этапы работы агента">
        {FLOW_NODES.map((node, idx) => {
          const isCurrent = !isComplete && idx === currentStepIdx
          const isDone = isComplete || idx < currentStepIdx
          const labels = ['Вход', 'Знания', 'Сервисы', 'Правила', 'Ответ']
          return (
            <button
              key={node.id}
              type="button"
              className={[
                'rt-step',
                isCurrent ? 'is-current' : '',
                isDone ? 'is-done' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={() => {
                if (node.id === 'result') {
                  setRunKey((k) => k + 1)
                } else {
                  onJumpToSection(node.id)
                }
              }}
            >
              <span className="rt-step-dot" aria-hidden="true" />
              <span>{labels[idx]}</span>
            </button>
          )
        })}
      </div>

      {/* Runtime window */}
      <div className="rt-card">
        <div className="rt-top">
          <div className="rt-top-left">
            <span className={isComplete ? 'rt-live-dot' : 'rt-live-dot is-busy'} aria-hidden="true" />
            <span>{trace.channelName}</span>
            <span className="rt-status">
              {isComplete ? trace.outcomeSummary : 'Думает...'}
            </span>
          </div>

          <div className="rt-top-right">
            {isExpert && (
              <div className="ctor-seg rt-view-seg" role="tablist" aria-label="Вид рантайма">
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'dialogue'}
                  className={viewMode === 'dialogue' ? 'is-active' : ''}
                  onClick={() => setViewMode('dialogue')}
                >
                  Диалог
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'json'}
                  className={viewMode === 'json' ? 'is-active' : ''}
                  onClick={() => setViewMode('json')}
                >
                  JSON
                </button>
              </div>
            )}

            {viewMode === 'dialogue' && (
              <>
                <button
                  type="button"
                  className={logsVisible ? 'rt-micro-btn is-active' : 'rt-micro-btn'}
                  onClick={() => setShowTechLogs((prev) => !prev)}
                >
                  Логи
                </button>
                <button
                  type="button"
                  className="rt-micro-btn"
                  onClick={() => setRunKey((k) => k + 1)}
                  aria-label="Повторить"
                >
                  ↻
                </button>
              </>
            )}
          </div>
        </div>

        {/* Active configuration pills reflecting client choices live */}
        <div className="rt-badges" aria-label="Активные параметры">
          {trace.activeBadges.map((badge) => (
            <span key={badge} className="rt-badge">
              {badge}
            </span>
          ))}
        </div>

        {viewMode === 'json' ? (
          <div className="rt-json-wrap" data-lenis-prevent="">
            <pre className="rt-live-json" tabIndex={0} data-lenis-prevent="">
              {liveJson}
            </pre>
          </div>
        ) : (
          <>
            {/* Live dialogue stream */}
            <div className="rt-stream" data-lenis-prevent="">
              {/* Client incoming message */}
              <motion.div
                key={`in-${configSignature}-${runKey}`}
                className="rt-msg rt-msg--client"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22 }}
              >
                <span className="rt-msg-who">Клиент · {trace.channelName}</span>
                <p className="rt-msg-body">{incomingStep.text}</p>
              </motion.div>

              {/* Human-readable agent thinking/actions */}
              <div className="rt-actions" aria-live="polite">
                {actionSteps.slice(0, visibleActionCount).map((step, idx) => (
                  <motion.div
                    key={`act-${configSignature}-${runKey}-${idx}`}
                    className="rt-action-row"
                    initial={{ opacity: 0, x: -4 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.2 }}
                  >
                    <div className="rt-action-line">
                      <span className="rt-action-check" aria-hidden="true">
                        ✓
                      </span>
                      <span>{step.humanAction}</span>
                    </div>
                    {logsVisible && (
                      <div className="rt-tech-log">
                        <span>{step.log}</span>
                        {step.extraLog && <span>{step.extraLog}</span>}
                      </div>
                    )}
                  </motion.div>
                ))}

                {!isComplete && (
                  <div className="rt-thinking" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </div>
                )}
              </div>

              {/* Agent reply */}
              {replyVisible && (
                <motion.div
                  key={`reply-${configSignature}-${runKey}`}
                  className={
                    trace.requiresApproval && !draftApproved
                      ? 'rt-msg rt-msg--draft'
                      : 'rt-msg rt-msg--agent'
                  }
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                >
                  <div className="rt-msg-head">
                    <span className="rt-msg-who">
                      {trace.requiresApproval && !draftApproved
                        ? 'Черновик · ждёт менеджера'
                        : draftApproved
                          ? 'Агент Suntra · подтверждено ✓'
                          : 'Агент Suntra'}
                    </span>
                    <span className="rt-msg-time">{trace.latencyLabel}</span>
                  </div>
                  <p className="rt-msg-body">{replyStep.text}</p>

                  {trace.requiresApproval && !draftApproved && (
                    <button
                      type="button"
                      className="rt-approve-btn"
                      onClick={() => setDraftApproved(true)}
                    >
                      Подтвердить и отправить →
                    </button>
                  )}

                  {logsVisible && (
                    <span
                      className={
                        trace.requiresApproval && !draftApproved
                          ? 'rt-tech-log-draft'
                          : 'rt-tech-log-invert'
                      }
                    >
                      {replyStep.log}
                    </span>
                  )}
                </motion.div>
              )}
            </div>

            {/* Interactive test triggers + custom question input */}
            <div className="rt-controls">
              <div className="rt-scenarios" role="group" aria-label="Тестовые ситуации">
                {SCENARIO_BUTTONS.map((btn) => {
                  const active = !activeCustomText && variant === btn.id
                  return (
                    <button
                      key={btn.id}
                      type="button"
                      aria-pressed={active}
                      className={active ? 'rt-scenario-btn is-active' : 'rt-scenario-btn'}
                      onClick={() => handleSelectScenario(btn.id)}
                    >
                      {btn.label}
                    </button>
                  )
                })}
              </div>

              <form className="rt-input-row" onSubmit={handleSendCustom}>
                <input
                  type="text"
                  className="rt-input"
                  placeholder="Проверьте сценарий: цена, 1С, скидка, возврат..."
                  value={customDraft}
                  onChange={(e) => setCustomDraft(e.target.value)}
                />
                <button type="submit" className="rt-send-btn" aria-label="Отправить вопрос">
                  ↵
                </button>
              </form>
            </div>
          </>
        )}
      </div>

      {/* Compact launch footer directly below runtime */}
      <div className="rt-footer">
        <div className="rt-summary">
          <span>{passport.launchDaysLabel}</span>
          <span className="rt-dot-sep" aria-hidden="true">
            ·
          </span>
          <span>{contourShort}</span>
          <span className="rt-dot-sep" aria-hidden="true">
            ·
          </span>
          <span>{passport.apiConnectorsCount} API</span>
        </div>

        <div className="rt-footer-actions">
          <button
            type="button"
            className="rt-spec-btn"
            onClick={() => onOpenDrawer('brief')}
          >
            Спецификация
          </button>
          <button
            type="button"
            className="rt-launch-btn"
            onClick={onLaunch}
          >
            Запустить агента
            <span className="btn-arrow" aria-hidden="true">
              →
            </span>
          </button>
        </div>
      </div>
    </aside>
  )
}
