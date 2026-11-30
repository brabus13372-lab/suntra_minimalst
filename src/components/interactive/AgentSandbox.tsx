import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { motion } from 'framer-motion'
import type { SandboxScenario } from '../../data/agents'

export function AgentSandbox({ scenarios }: { scenarios: SandboxScenario[] }) {
  const baseId = useId()
  const panelId = `${baseId}-panel`
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])
  const [scenarioIndex, setScenarioIndex] = useState(0)
  const [runKey, setRunKey] = useState(0)
  const [visibleSteps, setVisibleSteps] = useState(1)

  const scenario = scenarios[scenarioIndex] ?? scenarios[0]
  const totalSteps = scenario.messages.length + 1 // +1 step reveals full extracted card & logs
  const getTabId = (idx: number) => `${baseId}-tab-${idx}`
  const activeTabId = getTabId(scenarioIndex)

  const selectScenario = (idx: number) => {
    setScenarioIndex(idx)
    setRunKey((k) => k + 1)
  }

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null
    if (event.key === 'ArrowRight') {
      nextIdx = (idx + 1) % scenarios.length
    } else if (event.key === 'ArrowLeft') {
      nextIdx = (idx - 1 + scenarios.length) % scenarios.length
    } else if (event.key === 'Home') {
      nextIdx = 0
    } else if (event.key === 'End') {
      nextIdx = scenarios.length - 1
    }

    if (nextIdx !== null) {
      event.preventDefault()
      selectScenario(nextIdx)
      tabRefs.current[nextIdx]?.focus()
    }
  }

  useEffect(() => {
    setScenarioIndex(0)
    setRunKey((k) => k + 1)
  }, [scenarios])

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      setVisibleSteps(totalSteps)
      return
    }

    setVisibleSteps(1)
    let step = 1
    const timer = window.setInterval(() => {
      step += 1
      setVisibleSteps(step)
      if (step >= totalSteps) {
        window.clearInterval(timer)
      }
    }, 680)

    return () => window.clearInterval(timer)
  }, [scenario.id, runKey, totalSteps])

  const isComplete = visibleSteps >= totalSteps
  const visibleMessages = scenario.messages.slice(0, Math.min(visibleSteps, scenario.messages.length))
  const visibleLogsCount = isComplete
    ? scenario.toolLogs.length
    : Math.max(1, Math.floor((visibleSteps / totalSteps) * scenario.toolLogs.length))
  const visibleFieldsCount = isComplete
    ? scenario.outputFields.length
    : Math.max(1, Math.floor((visibleSteps / totalSteps) * scenario.outputFields.length))

  return (
    <div className="sandbox noise-surface" aria-label="Интерактивная симуляция работы агента">
      <div className="sandbox-bar">
        <div className="sandbox-bar-left">
          <span className="sandbox-status">
            <span className={isComplete ? 'sandbox-dot' : 'sandbox-dot running'} aria-hidden="true" />
            {isComplete ? 'COMPLETED' : 'PROCESSING'} · {scenario.channelLabel}
          </span>

          {scenarios.length > 1 && (
            <div className="sandbox-tabs" role="tablist" aria-label="Сценарии симуляции">
              {scenarios.map((item, idx) => (
                <button
                  key={item.id}
                  ref={(el) => {
                    tabRefs.current[idx] = el
                  }}
                  id={getTabId(idx)}
                  type="button"
                  role="tab"
                  aria-selected={idx === scenarioIndex}
                  aria-controls={panelId}
                  tabIndex={idx === scenarioIndex ? 0 : -1}
                  className={idx === scenarioIndex ? 'sandbox-tab active' : 'sandbox-tab'}
                  onClick={() => selectScenario(idx)}
                  onKeyDown={(event) => handleTabKeyDown(event, idx)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="sandbox-bar-right">
          <span className="sandbox-latency">LATENCY: {scenario.latency}</span>
          <button
            type="button"
            className="sandbox-replay"
            onClick={() => setRunKey((k) => k + 1)}
            aria-label="Перезапустить симуляцию"
          >
            Перезапустить <span aria-hidden="true">↻</span>
          </button>
        </div>
      </div>

      <div
        id={panelId}
        role="tabpanel"
        aria-labelledby={scenarios.length > 1 ? activeTabId : undefined}
        aria-label={scenarios.length <= 1 ? scenario.label : undefined}
        className="sandbox-grid"
      >
        <div className="sandbox-stream">
          <span className="sandbox-pane-label">Поток событий / диалог</span>
          <div className="sandbox-messages">
            {visibleMessages.map((msg, idx) => (
              <motion.div
                key={`${scenario.id}-${runKey}-${idx}`}
                className={`sandbox-msg sandbox-msg--${msg.role}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className="sandbox-msg-head">
                  <span className="sandbox-msg-author">{msg.author}</span>
                  <span>{msg.time}</span>
                </div>
                <p className="sandbox-msg-text">{msg.text}</p>
              </motion.div>
            ))}
          </div>
        </div>

        <div className="sandbox-inspector">
          <div>
            <span className="sandbox-pane-label">Под капотом · В реальном времени</span>
            <p className="sandbox-output-title">{scenario.outputTitle}</p>

            <div className="sandbox-fields">
              {scenario.outputFields.slice(0, visibleFieldsCount).map((field, idx) => (
                <motion.div
                  key={`${scenario.id}-${runKey}-field-${idx}`}
                  className={field.highlight ? 'sandbox-field highlight' : 'sandbox-field'}
                  initial={{ opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                >
                  <span className="sandbox-field-key">{field.key}</span>
                  <span className="sandbox-field-val">{field.value}</span>
                </motion.div>
              ))}
            </div>
          </div>

          <div className="sandbox-logs" aria-label="Лог системных вызовов">
            {scenario.toolLogs.slice(0, visibleLogsCount).map((line, idx) => (
              <motion.span
                key={`${scenario.id}-${runKey}-log-${idx}`}
                className="sandbox-log-line"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.24 }}
              >
                {line}
              </motion.span>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
