import { useEffect, useState } from 'react'
import { LayoutGroup, motion, type MotionValue } from 'framer-motion'
import { Link } from 'react-router-dom'
import { AGENTS } from '../data/agents'
import { AgentCard } from './AgentCard'

export function Agents({
  opacity,
  y,
  pointerEvents,
  inactive,
  onAutomate,
  onActiveAgentChange,
}: {
  opacity: MotionValue<number>
  y: MotionValue<number>
  pointerEvents: MotionValue<'auto' | 'none'>
  inactive: boolean
  onAutomate: (agentTitle?: string) => void
  onActiveAgentChange: (index: number | null) => void
}) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)

  useEffect(() => {
    const openIndex = openId ? AGENTS.findIndex((item) => item.id === openId) : -1
    if (openIndex >= 0) {
      onActiveAgentChange(openIndex)
    } else {
      onActiveAgentChange(hoveredIndex)
    }
  }, [hoveredIndex, onActiveAgentChange, openId])

  return (
    <motion.section
      className="agents"
      style={{ opacity, pointerEvents }}
      aria-label="Агенты"
      aria-hidden={inactive || undefined}
      inert={inactive || undefined}
    >
      <motion.div className="agents-inner" style={{ y }}>
        <div className="agents-head">
          <div className="agents-head-main">
            <p className="agents-eyebrow">Каталог решений · 06 агентов</p>
            <h2>Наши агенты для экономии вашего времени</h2>
            <div className="rule" />
          </div>
          <div className="agents-head-aside">
            <p className="agents-sub">
              Каждый агент настраивается под ваши регламенты, стиль общения и внутренние сервисы. Выберите карточку,
              чтобы раскрыть сценарии и эффект.
            </p>
            <Link to="/agents" className="agents-catalog-link">
              Весь каталог и сценарии
              <span className="btn-arrow" aria-hidden="true">
                →
              </span>
            </Link>
          </div>
        </div>

        <LayoutGroup>
          <div className="agent-list">
            {AGENTS.map((agent, idx) => (
              <AgentCard
                key={agent.id}
                id={agent.id}
                index={agent.index}
                kind={agent.kind}
                channel={agent.channel}
                title={agent.title}
                brief={agent.brief}
                detail={agent.detail}
                features={agent.features}
                metric={agent.metric}
                cta={agent.cta}
                open={openId === agent.id}
                dimmed={openId !== null && openId !== agent.id}
                onToggle={() => setOpenId((current) => (current === agent.id ? null : agent.id))}
                onAutomate={() => onAutomate(agent.title)}
                onHoverChange={(hovering) => setHoveredIndex(hovering ? idx : null)}
              />
            ))}
          </div>
        </LayoutGroup>
      </motion.div>
    </motion.section>
  )
}
