import { useState } from 'react'
import { LayoutGroup, motion, type MotionValue } from 'framer-motion'
import { AgentCard } from './AgentCard'

const AGENTS = [
  {
    id: 'messages',
    kind: 'messages' as const,
    title: 'Агент для ответа сообщений',
    brief: 'Отвечает клиентам в чатах и мессенджерах.',
    detail:
      'Берёт переписку на себя: отвечает в почте и мессенджерах в вашем тоне, не теряет заявки и передаёт сложные случаи человеку.',
    cta: 'Автоматизировать почту',
  },
  {
    id: 'calls',
    kind: 'calls' as const,
    title: 'Агент для звонков',
    brief: 'Принимает и совершает звонки.',
    detail:
      'Принимает входящие и звонит по сценарию: уточняет запрос, записывает клиента и оставляет короткий итог разговора.',
    cta: 'Автоматизировать звонки',
  },
  {
    id: 'notes',
    kind: 'notes' as const,
    title: 'Агент для записей',
    brief: 'Ведёт записи, протоколы и задачи.',
    detail:
      'Собирает встречи, протоколы и задачи в одну ленту и раскладывает их по делам без ручной переписки.',
    cta: 'Автоматизировать записи',
  },
]

export function Agents({
  opacity,
  pointerEvents,
  onAutomate,
}: {
  opacity: MotionValue<number>
  pointerEvents: MotionValue<'auto' | 'none'>
  onAutomate: () => void
}) {
  const [openId, setOpenId] = useState<string | null>(null)

  return (
    <motion.section className="agents" style={{ opacity, pointerEvents }} aria-label="Агенты" data-lenis-prevent>
      <h2>Наши агенты для экономии вашего времени</h2>
      <div className="rule" />
      <LayoutGroup>
        <div className="agent-list">
          {AGENTS.map((agent) => (
            <AgentCard
              key={agent.id}
              kind={agent.kind}
              title={agent.title}
              brief={agent.brief}
              detail={agent.detail}
              cta={agent.cta}
              open={openId === agent.id}
              dimmed={openId !== null && openId !== agent.id}
              onToggle={() => setOpenId((current) => (current === agent.id ? null : agent.id))}
              onAutomate={onAutomate}
            />
          ))}
        </div>
      </LayoutGroup>
    </motion.section>
  )
}
