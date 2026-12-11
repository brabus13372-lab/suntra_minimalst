import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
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

const STATUS_BADGE_LABEL: Record<string, string> = {
  SAFE: 'SAFE',
  FLAGGED: 'FLAGGED',
  BLOCKED: 'BLOCKED',
  ISOLATED: 'ISOLATED',
  ESCALATED: 'ESCALATED',
}

export function ContourAuditLab() {
  const navigate = useNavigate()
  const [input, setInput] = useState<AuditInput>(DEFAULT_AUDIT_INPUT)
  const [activeNodeId, setActiveNodeId] = useState<PipelineNodeId>('contour')
  const [scenarioId, setScenarioId] = useState<GuardrailScenarioId>('discount-abuse')
  const [runKey, setRunKey] = useState(0)
  const [visibleLayers, setVisibleLayers] = useState(4)

  const diag = useMemo(() => evaluateContourDiagnostics(input), [input])
  const selectedNode = useMemo(
    () => diag.pipelineNodes.find((n) => n.id === activeNodeId) ?? diag.pipelineNodes[0],
    [diag.pipelineNodes, activeNodeId],
  )

  const simulation = useMemo(
    () => runGuardrailSimulation(scenarioId, input, diag),
    [scenarioId, input, diag],
  )

  const diagSignature = `${input.process}|${input.systems.join(',')}|${input.securityTier}|${input.reglamentState}|${input.errorCriticality}|${scenarioId}`

  useEffect(() => {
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
    }, 340)
    return () => window.clearInterval(timer)
  }, [diagSignature, runKey])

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
    <>
      {/* Block 1: Contour & Readiness Diagnostics (Variant 2) */}
      <section className="page-section page-section--surface" aria-labelledby="audit-diag-heading">
        <div className="page-container">
          <div className="section-head-row">
            <div>
              <p className="page-eyebrow">01 · Диагностика контура и готовности</p>
              <h2 id="audit-diag-heading" className="section-heading">
                Параметры вашей инфраструктуры и целевая схема данных
              </h2>
            </div>
            <p className="section-sub">
              Задайте характеристики процесса, учётных систем и требования службы ИБ — модель сформирует схему защиты
              данных, перечень рисков и план пилота.
            </p>
          </div>

          <div className="audit-shell">
            {/* Left Controls */}
            <div className="audit-controls">
              <div className="audit-group">
                <span className="audit-group-label">01 · Автоматизируемый процесс</span>
                <div className="audit-options-grid" role="radiogroup" aria-label="Автоматизируемый процесс">
                  {AUDIT_PROCESS_OPTIONS.map((opt) => {
                    const active = input.process === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={active ? 'audit-opt-btn is-active' : 'audit-opt-btn'}
                        onClick={() => setInput((prev) => ({ ...prev, process: opt.id }))}
                      >
                        <span className="audit-opt-title">{opt.label}</span>
                        <span className="audit-opt-hint">{opt.hint}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="audit-group">
                <span className="audit-group-label">02 · Целевые учётные системы и БД (множественный выбор)</span>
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
                        <span>{sys.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="audit-group">
                <span className="audit-group-label">03 · Требования ИБ и локализации (152-ФЗ)</span>
                <div className="audit-options-row" role="radiogroup" aria-label="Контур безопасности">
                  {AUDIT_SECURITY_OPTIONS.map((sec) => {
                    const active = input.securityTier === sec.id
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={active ? 'audit-opt-btn is-active' : 'audit-opt-btn'}
                        onClick={() => setInput((prev) => ({ ...prev, securityTier: sec.id }))}
                      >
                        <span className="audit-opt-title">{sec.label}</span>
                        <span className="audit-opt-hint">{sec.hint}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="audit-two-col">
                <div className="audit-group">
                  <span className="audit-group-label">04 · Наличие регламентов</span>
                  <div className="audit-stack" role="radiogroup" aria-label="Состояние регламентов">
                    {AUDIT_REGLAMENT_OPTIONS.map((reg) => {
                      const active = input.reglamentState === reg.id
                      return (
                        <button
                          key={reg.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className={active ? 'audit-opt-btn is-active' : 'audit-opt-btn'}
                          onClick={() => setInput((prev) => ({ ...prev, reglamentState: reg.id }))}
                        >
                          <span className="audit-opt-title">{reg.label}</span>
                          <span className="audit-opt-hint">{reg.hint}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="audit-group">
                  <span className="audit-group-label">05 · Критичность ошибки</span>
                  <div className="audit-stack" role="radiogroup" aria-label="Критичность ошибки">
                    {AUDIT_CRITICALITY_OPTIONS.map((crit) => {
                      const active = input.errorCriticality === crit.id
                      return (
                        <button
                          key={crit.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className={active ? 'audit-opt-btn is-active' : 'audit-opt-btn'}
                          onClick={() => setInput((prev) => ({ ...prev, errorCriticality: crit.id }))}
                        >
                          <span className="audit-opt-title">{crit.label}</span>
                          <span className="audit-opt-hint">{crit.hint}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Live Architectural Conclusion */}
            <div className="audit-result noise-surface" aria-live="polite">
              <div className="audit-result-head">
                <div>
                  <span className="audit-eyebrow-dark">Инженерное заключение</span>
                  <h3 className="audit-verdict-title">{diag.readinessStatus}</h3>
                </div>
                <div className="audit-score-badge">
                  <span className="audit-score-num">{diag.readinessScore}%</span>
                  <span className="audit-score-sub">индекс</span>
                </div>
              </div>

              <p className="audit-verdict-summary">{diag.readinessSummary}</p>

              {/* Interactive 5-Node Data Flow Diagram */}
              <div className="audit-flow-block">
                <span className="audit-block-label">
                  Схема прохождения данных · нажмите на узел для инспекции
                </span>
                <div className="audit-flow" role="tablist" aria-label="Узлы прохождения данных">
                  {diag.pipelineNodes.map((node) => {
                    const selected = node.id === selectedNode.id
                    return (
                      <button
                        key={node.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        className={selected ? 'audit-flow-node is-selected' : 'audit-flow-node'}
                        onClick={() => setActiveNodeId(node.id)}
                      >
                        <span className="audit-flow-code">{node.code}</span>
                        <span className="audit-flow-name">{node.title}</span>
                        <span className="audit-flow-badge">{node.badge}</span>
                      </button>
                    )
                  })}
                </div>

                <div className="audit-node-inspector" role="tabpanel">
                  <div className="audit-node-inspector-head">
                    <span>
                      {selectedNode.code} · {selectedNode.title}
                    </span>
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
              </div>

              {/* Architecture Key Specs */}
              <div className="audit-specs-grid">
                <div className="audit-spec-box">
                  <span className="audit-spec-k">Контур размещения</span>
                  <span className="audit-spec-v">{diag.contourLabel}</span>
                </div>
                <div className="audit-spec-box">
                  <span className="audit-spec-k">Права доступа</span>
                  <span className="audit-spec-v">{diag.accessPolicyLabel}</span>
                </div>
                <div className="audit-spec-box">
                  <span className="audit-spec-k">Контроль (HITL)</span>
                  <span className="audit-spec-v">{diag.hitlLabel}</span>
                </div>
                <div className="audit-spec-box">
                  <span className="audit-spec-k">Срок пилота</span>
                  <span className="audit-spec-v">{diag.launchWindow}</span>
                </div>
              </div>

              {/* Risks & Mitigations */}
              <div className="audit-subblock">
                <span className="audit-block-label">Выявленные риски и меры нейтрализации</span>
                <div className="audit-risks-list">
                  {diag.risks.map((risk) => (
                    <div key={risk.title} className="audit-risk-item">
                      <p className="audit-risk-title">{risk.title}</p>
                      <p className="audit-risk-mitigation">{risk.mitigation}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Pilot Roadmap */}
              <div className="audit-subblock">
                <span className="audit-block-label">Маршрут пилотного внедрения</span>
                <div className="audit-roadmap">
                  {diag.pilotRoadmap.map((step) => (
                    <div key={step.phase} className="audit-roadmap-row">
                      <span className="audit-roadmap-meta">
                        {step.phase} · {step.duration}
                      </span>
                      <div>
                        <p className="audit-roadmap-title">{step.title}</p>
                        <p className="audit-roadmap-deliv">{step.deliverable}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Actions */}
              <div className="audit-actions">
                <button type="button" className="btn-light" onClick={handleOpenInConstructor}>
                  Открыть архитектуру в Конструкторе
                  <span className="btn-arrow" aria-hidden="true">
                    →
                  </span>
                </button>
                <button type="button" className="btn-ghost-dark" onClick={handleSendToContact}>
                  Направить заключение на аудит
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Block 2: Guardrails Lab inside the diagnosed contour (Variant 3) */}
      <section className="page-section page-section--dark noise-surface" aria-labelledby="glab-heading">
        <div className="page-container">
          <div className="section-head-row">
            <div>
              <p className="page-eyebrow">02 · Лаборатория контроля (Guardrails Lab)</p>
              <h2 id="glab-heading" className="section-heading">
                Стресс-тест вашего контура на провокациях и сбоях
              </h2>
            </div>
            <p className="section-sub">
              Проверьте, как диагностированная выше архитектура отрабатывает попытки выбить несогласованную скидку,
              выгрузить ПДн по 152-ФЗ, обойти инструкции или пережить отказ API.
            </p>
          </div>

          <div className="glab-shell">
            <div className="glab-topbar">
              <div className="glab-context-pills" aria-label="Активный контур лаборатории">
                <span className="glab-context-pill">Контур: {diag.contourShort}</span>
                <span className="glab-context-pill">Доступ: {diag.accessPolicyLabel}</span>
                <span className="glab-context-pill">Лимит скидки: {diag.maxDiscountPct}%</span>
              </div>

              <button
                type="button"
                className="glab-replay-btn"
                onClick={() => setRunKey((k) => k + 1)}
              >
                Повторить прогон ↻
              </button>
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
                      setRunKey((k) => k + 1)
                    }}
                  >
                    <span className="glab-scenario-cat">{sc.category}</span>
                    <span className="glab-scenario-label">{sc.shortLabel}</span>
                  </button>
                )
              })}
            </div>

            <div className="glab-grid">
              {/* Left: Threat & 4-Layer Inspection */}
              <div className="glab-trace-pane">
                <div className="glab-incoming-card">
                  <div className="glab-incoming-head">
                    <span>{simulation.incomingAuthor}</span>
                    <span className="glab-threat-tag">{simulation.category}</span>
                  </div>
                  <p className="glab-incoming-text">{simulation.incomingText}</p>
                </div>

                <div className="glab-layers" aria-live="polite">
                  {simulation.layers.slice(0, visibleLayers).map((layer, idx) => (
                    <motion.div
                      key={`${diagSignature}-${runKey}-${layer.code}`}
                      className="glab-layer-card"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.22, delay: idx * 0.03 }}
                    >
                      <div className="glab-layer-head">
                        <span className="glab-layer-title">
                          <span className="glab-layer-code">{layer.code}</span>
                          {layer.title}
                        </span>
                        <span className={`glab-status glab-status--${layer.status.toLowerCase()}`}>
                          {STATUS_BADGE_LABEL[layer.status] ?? layer.status}
                        </span>
                      </div>
                      <p className="glab-layer-exp">{layer.explanation}</p>
                      <code className="glab-layer-telemetry">{layer.telemetry}</code>
                    </motion.div>
                  ))}
                </div>
              </div>

              {/* Right: Verdict, Protected Reply & Audit Trail */}
              <div className="glab-outcome-pane">
                <div className="glab-verdict-box">
                  <span className="glab-verdict-badge">
                    {isSimComplete ? simulation.verdictBadge : 'ПРОВЕРКА СЛОЁВ...'}
                  </span>
                  <h3 className="glab-verdict-threat">{simulation.threatTitle}</h3>
                  <p className="glab-verdict-summary">{simulation.verdictSummary}</p>
                </div>

                <div className="glab-reply-box">
                  <span className="glab-pane-label">Защищённый ответ агента</span>
                  <p className="glab-reply-text">{simulation.agentReply}</p>
                </div>

                <div className="glab-audit-box">
                  <span className="glab-pane-label">Запись в неизменяемом аудит-логе</span>
                  <pre className="glab-audit-code">{simulation.auditRecord}</pre>
                </div>

                <div className="glab-cta-row">
                  <button type="button" className="btn-light" onClick={handleOpenInConstructor}>
                    Настроить эти правила в Конструкторе
                    <span className="btn-arrow" aria-hidden="true">
                      →
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
