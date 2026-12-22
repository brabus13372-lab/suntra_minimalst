import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AUDIT_CRITICALITY_OPTIONS,
  AUDIT_PROCESS_OPTIONS,
  AUDIT_REGLAMENT_OPTIONS,
  AUDIT_SECURITY_OPTIONS,
  AUDIT_SYSTEM_OPTIONS,
  DEFAULT_AUDIT_INPUT,
  GUARDRAIL_SCENARIOS,
  buildAuditBriefNote,
  buildConstructorDraftFromAudit,
  evaluateContourDiagnostics,
  runGuardrailSimulation,
  type AuditInput,
  type AuditSystemId,
  type GuardrailScenarioId,
  type PipelineNodeId,
} from '../../data/audit'
import { saveConstructorDraft } from '../../services/constructorDraft'

export type AuditTabId = 'diagnostics' | 'stress-test'

const STATUS_BADGE_LABEL: Record<string, string> = {
  SAFE: 'OK',
  FLAGGED: 'РИСК',
  BLOCKED: 'СТОП',
  ISOLATED: 'ИЗОЛ',
  ESCALATED: 'ЭСК',
}

type ContourAuditLabProps = {
  activeTab: AuditTabId
  onTabChange: (tab: AuditTabId) => void
}

export function ContourAuditLab({ activeTab, onTabChange }: ContourAuditLabProps) {
  const navigate = useNavigate()
  const [input, setInput] = useState<AuditInput>(DEFAULT_AUDIT_INPUT)
  const [selectedNodeId, setSelectedNodeId] = useState<PipelineNodeId | null>(null)
  const [risksOpen, setRisksOpen] = useState(false)

  const [scenarioId, setScenarioId] = useState<GuardrailScenarioId>('discount-abuse')
  const [activeLayerCode, setActiveLayerCode] = useState<string | null>(null)
  const [auditLogOpen, setAuditLogOpen] = useState(false)
  const [runKey, setRunKey] = useState(0)
  const [visibleLayers, setVisibleLayers] = useState(4)

  const diag = useMemo(() => evaluateContourDiagnostics(input), [input])
  const selectedNode = useMemo(
    () => (selectedNodeId ? diag.pipelineNodes.find((n) => n.id === selectedNodeId) ?? null : null),
    [diag.pipelineNodes, selectedNodeId],
  )

  const simulation = useMemo(
    () => runGuardrailSimulation(scenarioId, input, diag),
    [scenarioId, input, diag],
  )

  const diagSignature = `${input.process}|${input.systems.join(',')}|${input.securityTier}|${input.reglamentState}|${input.errorCriticality}|${scenarioId}`

  useEffect(() => {
    if (activeTab !== 'stress-test' || runKey === 0) {
      setVisibleLayers(4)
      return
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      setVisibleLayers(4)
      return
    }
    setVisibleLayers(1)
    let step = 1
    const timer = window.setInterval(() => {
      step += 1
      setVisibleLayers(step)
      if (step >= 4) {
        window.clearInterval(timer)
      }
    }, 220)
    return () => window.clearInterval(timer)
  }, [activeTab, diagSignature, runKey])

  const toggleSystem = (id: AuditSystemId) => {
    setInput((prev) => {
      const exists = prev.systems.includes(id)
      const nextSystems = exists ? prev.systems.filter((s) => s !== id) : [...prev.systems, id]
      return { ...prev, systems: nextSystems }
    })
  }

  const handleOpenInConstructor = () => {
    const draft = buildConstructorDraftFromAudit(input)
    saveConstructorDraft(draft)
    navigate('/constructor', { state: { restoreDraft: true } })
  }

  const handleSendToContact = () => {
    const draft = buildConstructorDraftFromAudit(input)
    saveConstructorDraft(draft)
    const summary = `${draft.launchDaysLabel} · ${draft.channelsCount} кан. · ${draft.apiConnectorsCount} API · ${draft.contourLabel}`
    navigate('/about#contact', {
      state: {
        focusForm: true,
        agent: diag.presetTitle,
        note: buildAuditBriefNote(input, diag),
        architectureBrief: draft.briefText,
        architectureSummary: summary,
        architectureJson: draft.jsonText,
        constructorDraft: draft,
        ts: Date.now(),
      },
    })
  }

  const isSimComplete = visibleLayers >= 4

  return (
    <section className="page-section page-section--surface audit-workspace">
      <div className="page-container">
        <AnimatePresence mode="wait" initial={false}>
        {activeTab === 'diagnostics' ? (
          <motion.div
            key="diagnostics"
            id="audit-panel-diagnostics"
            role="tabpanel"
            aria-labelledby="audit-tab-diagnostics"
            className="audit-shell"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            {/* Left Controls */}
            <div className="audit-controls">
              <div className="audit-group">
                <span className="audit-group-label">Процесс</span>
                <div className="audit-chips" role="radiogroup" aria-label="Автоматизируемый процесс">
                  {AUDIT_PROCESS_OPTIONS.map((opt) => {
                    const active = input.process === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={active ? 'audit-chip is-active' : 'audit-chip'}
                        onClick={() => setInput((prev) => ({ ...prev, process: opt.id }))}
                      >
                        {opt.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="audit-group">
                <span className="audit-group-label">Системы</span>
                <div className="audit-chips" role="group" aria-label="Учётные системы">
                  {AUDIT_SYSTEM_OPTIONS.map((sys) => {
                    const active = input.systems.includes(sys.id)
                    return (
                      <button
                        key={sys.id}
                        type="button"
                        aria-pressed={active}
                        className={active ? 'audit-chip is-active' : 'audit-chip'}
                        onClick={() => toggleSystem(sys.id)}
                      >
                        {sys.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="audit-group">
                <span className="audit-group-label">Размещение (152-ФЗ)</span>
                <div className="audit-segments" role="radiogroup" aria-label="Контур безопасности">
                  {AUDIT_SECURITY_OPTIONS.map((sec) => {
                    const active = input.securityTier === sec.id
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={active ? 'audit-segment is-active' : 'audit-segment'}
                        onClick={() => setInput((prev) => ({ ...prev, securityTier: sec.id }))}
                      >
                        {sec.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="audit-group">
                <span className="audit-group-label">Регламенты</span>
                <div className="audit-segments" role="radiogroup" aria-label="Состояние регламентов">
                  {AUDIT_REGLAMENT_OPTIONS.map((reg) => {
                    const active = input.reglamentState === reg.id
                    return (
                      <button
                        key={reg.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={active ? 'audit-segment is-active' : 'audit-segment'}
                        onClick={() => setInput((prev) => ({ ...prev, reglamentState: reg.id }))}
                      >
                        {reg.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="audit-group">
                <span className="audit-group-label">Цена ошибки</span>
                <div className="audit-segments" role="radiogroup" aria-label="Критичность ошибки">
                  {AUDIT_CRITICALITY_OPTIONS.map((crit) => {
                    const active = input.errorCriticality === crit.id
                    return (
                      <button
                        key={crit.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={active ? 'audit-segment is-active' : 'audit-segment'}
                        onClick={() => setInput((prev) => ({ ...prev, errorCriticality: crit.id }))}
                      >
                        {crit.label}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* Right Live Verdict */}
            <div className="audit-result" aria-live="polite">
              <div className="audit-result-head">
                <div>
                  <h2 className="audit-verdict-title">{diag.readinessStatus}</h2>
                  <p className="audit-verdict-summary">{diag.readinessSummary}</p>
                </div>
                <div className="audit-score-badge">
                  <span className="audit-score-num">{diag.readinessScore}%</span>
                  <span className="audit-score-sub">готовность</span>
                </div>
              </div>

              <div className="audit-specs-grid">
                <div className="audit-spec-box">
                  <span className="audit-spec-k">Контур</span>
                  <span className="audit-spec-v">{diag.contourLabel}</span>
                </div>
                <div className="audit-spec-box">
                  <span className="audit-spec-k">Доступ</span>
                  <span className="audit-spec-v">{diag.accessPolicyShort}</span>
                </div>
                <div className="audit-spec-box">
                  <span className="audit-spec-k">Контроль</span>
                  <span className="audit-spec-v">{diag.hitlShort}</span>
                </div>
                <div className="audit-spec-box">
                  <span className="audit-spec-k">Срок пилота</span>
                  <span className="audit-spec-v">{diag.launchWindow}</span>
                </div>
              </div>

              <div className="audit-flow-block">
                <div className="audit-block-head">
                  <span className="audit-block-label">Маршрут данных</span>
                  <span className="audit-block-hint">нажмите на узел</span>
                </div>
                <div className="audit-flow" role="group" aria-label="Узлы прохождения данных">
                  {diag.pipelineNodes.map((node) => {
                    const selected = node.id === selectedNodeId
                    return (
                      <button
                        key={node.id}
                        type="button"
                        aria-expanded={selected}
                        className={selected ? 'audit-flow-node is-selected' : 'audit-flow-node'}
                        onClick={() =>
                          setSelectedNodeId((prev) => (prev === node.id ? null : node.id))
                        }
                      >
                        <span className="audit-flow-name">{node.title}</span>
                        <span className="audit-flow-badge">{node.badge}</span>
                      </button>
                    )
                  })}
                </div>

                <AnimatePresence initial={false}>
                  {selectedNode && (
                    <motion.div
                      key={selectedNode.id}
                      className="audit-node-inspector"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <div className="audit-node-inspector-inner">
                        <div className="audit-node-inspector-head">
                          <span>{selectedNode.title}</span>
                          <span className="audit-node-inspector-badge">{selectedNode.badge}</span>
                        </div>
                        <p className="audit-node-inspector-summary">{selectedNode.summary}</p>
                        <p className="audit-node-inspector-detail">{selectedNode.detail}</p>
                        <div className="audit-node-protections">
                          {selectedNode.protections.map((item) => (
                            <span key={item} className="audit-protection-pill">
                              {item}
                            </span>
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="audit-disclosure">
                <button
                  type="button"
                  className="audit-disclosure-trigger"
                  aria-expanded={risksOpen}
                  aria-controls="audit-risks-panel"
                  onClick={() => setRisksOpen((open) => !open)}
                >
                  <span>Риски и меры защиты · {diag.risks.length}</span>
                  <span className="audit-disclosure-icon" aria-hidden="true">
                    +
                  </span>
                </button>
                <AnimatePresence initial={false}>
                  {risksOpen && (
                    <motion.div
                      id="audit-risks-panel"
                      className="audit-disclosure-body"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <div className="audit-risks-list">
                        {diag.risks.map((risk) => (
                          <div key={risk.title} className="audit-risk-item">
                            <p className="audit-risk-title">{risk.title}</p>
                            <p className="audit-risk-mitigation">{risk.mitigation}</p>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="audit-actions">
                <button type="button" className="btn-light" onClick={handleOpenInConstructor}>
                  Открыть в Конструкторе
                  <span className="btn-arrow" aria-hidden="true">
                    →
                  </span>
                </button>
                <button type="button" className="btn-ghost-dark" onClick={handleSendToContact}>
                  Запросить аудит
                </button>
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="stress-test"
            id="audit-panel-stress-test"
            role="tabpanel"
            aria-labelledby="audit-tab-stress-test"
            className="glab-shell"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="glab-topbar">
              <span className="glab-context-text">
                Контур: <strong>{diag.contourShort}</strong> · {diag.accessPolicyShort} · скидка ≤{' '}
                {diag.maxDiscountPct}%
              </span>

              <div className="glab-topbar-actions">
                <button
                  type="button"
                  className="glab-context-edit"
                  onClick={() => onTabChange('diagnostics')}
                >
                  Изменить
                </button>
                <button
                  type="button"
                  className="glab-replay-btn"
                  onClick={() => setRunKey((k) => k + 1)}
                >
                  Повторить ↻
                </button>
              </div>
            </div>

            <div className="glab-scenarios" role="tablist" aria-label="Стресс-сценарии">
              {GUARDRAIL_SCENARIOS.map((sc) => {
                const active = sc.id === scenarioId
                return (
                  <button
                    key={sc.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={active ? 'glab-scenario-btn is-active' : 'glab-scenario-btn'}
                    onClick={() => {
                      setScenarioId(sc.id)
                      setActiveLayerCode(null)
                      setRunKey((k) => k + 1)
                    }}
                  >
                    {sc.shortLabel}
                  </button>
                )
              })}
            </div>

            <div className="glab-grid">
              {/* Left: Provocation + Compact 4-Layer Chain */}
              <div className="glab-trace-pane">
                <div className="glab-incoming-card">
                  <div className="glab-incoming-head">
                    <span>{simulation.incomingAuthor}</span>
                    <span className="glab-threat-tag">{simulation.category}</span>
                  </div>
                  <p className="glab-incoming-text">{simulation.incomingText}</p>
                </div>

                <div className="glab-layers" aria-live="polite">
                  {simulation.layers.map((layer, idx) => {
                    const isRevealed = idx < visibleLayers
                    const expanded = isRevealed && activeLayerCode === layer.code
                    return (
                      <motion.div
                        key={layer.code}
                        className={[
                          'glab-layer-row',
                          expanded ? 'is-open' : '',
                          !isRevealed ? 'is-pending' : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        initial={false}
                        animate={
                          isRevealed
                            ? { opacity: 1, y: 0 }
                            : { opacity: 0.28, y: 4 }
                        }
                        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                      >
                        <button
                          type="button"
                          className="glab-layer-btn"
                          aria-expanded={expanded}
                          disabled={!isRevealed}
                          onClick={() =>
                            setActiveLayerCode((prev) => (prev === layer.code ? null : layer.code))
                          }
                        >
                          <span className="glab-layer-title">
                            <span className="glab-layer-code">{layer.code}</span>
                            <span>{layer.title}</span>
                          </span>
                          <span className="glab-layer-right">
                            <span
                              className={
                                isRevealed
                                  ? `glab-status glab-status--${layer.status.toLowerCase()}`
                                  : 'glab-status glab-status--safe'
                              }
                            >
                              {isRevealed ? (STATUS_BADGE_LABEL[layer.status] ?? layer.status) : '...'}
                            </span>
                            <span className="glab-layer-plus" aria-hidden="true">
                              +
                            </span>
                          </span>
                        </button>

                        <AnimatePresence initial={false}>
                          {expanded && (
                            <motion.div
                              className="glab-layer-detail"
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }}
                              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                            >
                              <p className="glab-layer-exp">{layer.explanation}</p>
                              <code className="glab-layer-telemetry">{layer.telemetry}</code>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </motion.div>
                    )
                  })}
                </div>

                <div className="audit-disclosure glab-disclosure">
                  <button
                    type="button"
                    className="audit-disclosure-trigger"
                    aria-expanded={auditLogOpen}
                    aria-controls="glab-audit-log-panel"
                    onClick={() => setAuditLogOpen((open) => !open)}
                  >
                    <span>Аудит-лог и телеметрия</span>
                    <span className="audit-disclosure-icon" aria-hidden="true">
                      +
                    </span>
                  </button>
                  <AnimatePresence initial={false}>
                    {auditLogOpen && (
                      <motion.div
                        id="glab-audit-log-panel"
                        className="audit-disclosure-body"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      >
                        <pre className="glab-audit-code">
                          {[
                            simulation.auditRecord,
                            ...simulation.layers.map((l) => `${l.code}: ${l.telemetry}`),
                          ].join('\n')}
                        </pre>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* Right: Verdict + Protected Reply + Actions */}
              <div className="glab-outcome-pane">
                <div className="glab-verdict-box">
                  <span className="glab-verdict-badge">
                    {isSimComplete ? simulation.verdictBadge : 'ПРОВЕРКА СЛОЁВ...'}
                  </span>
                  <p className="glab-verdict-summary">{simulation.verdictSummary}</p>
                </div>

                <div className="glab-reply-box">
                  <span className="glab-pane-label">Ответ агента клиенту</span>
                  <p className="glab-reply-text">{simulation.agentReply}</p>
                </div>

                <div className="audit-actions glab-actions">
                  <button type="button" className="btn-light" onClick={handleOpenInConstructor}>
                    Настроить в Конструкторе
                    <span className="btn-arrow" aria-hidden="true">
                      →
                    </span>
                  </button>
                  <button type="button" className="btn-ghost-dark" onClick={handleSendToContact}>
                    Запросить аудит
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
        </AnimatePresence>
      </div>
    </section>
  )
}
