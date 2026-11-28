import { useState } from 'react'
import { LayoutGroup, motion, type MotionValue } from 'framer-motion'
import { AgentCard, type AgentKind } from './AgentCard'

export type AgentItem = {
  id: string
  index: string
  kind: AgentKind
  channel: string
  title: string
  brief: string
  detail: string
  features: string[]
  metric: string
  cta: string
}

const AGENTS: AgentItem[] = [
  {
    id: 'messages',
    index: '01',
    kind: 'messages',
    channel: 'Telegram · WhatsApp · Почта',
    title: 'Агент для сообщений',
    brief: 'Мгновенно отвечает клиентам в чатах и почте в тоне вашего бренда.',
    detail:
      'Ведёт диалоги в мессенджерах, соцсетях и электронной почте 24/7. Квалифицирует заявки, отвечает по базе знаний, делает расчёт и аккуратно передаёт сложные случаи менеджеру со сводкой контекста.',
    features: ['Ответ за 3–5 секунд', 'Тон вашего бренда', 'Передача контекста в CRM'],
    metric: '−70% ручной переписки',
    cta: 'Автоматизировать сообщения',
  },
  {
    id: 'calls',
    index: '02',
    kind: 'calls',
    channel: 'Телефония · SIP · Запись',
    title: 'Голосовой агент',
    brief: 'Принимает входящие и ведёт исходящие звонки естественным голосом.',
    detail:
      'Отвечает без очередей и гудков, уточняет запрос, записывает на встречу или подтверждает заказ. После разговора формирует короткое резюме, расшифровку и фиксирует договорённости в системе.',
    features: ['Естественная речь', 'Запись и перенос встреч', 'Итог каждого звонка'],
    metric: '0 пропущенных звонков',
    cta: 'Автоматизировать звонки',
  },
  {
    id: 'notes',
    index: '03',
    kind: 'notes',
    channel: 'Zoom · Meet · Трекеры',
    title: 'Агент для встреч и записей',
    brief: 'Фиксирует итоги созвонов, протоколы и превращает их в задачи.',
    detail:
      'Присутствует на встречах, выделяет решения, ответственных и сроки. Автоматически раскладывает поручения в Notion, Jira или Bitrix24 и напоминает команде о контрольных точках.',
    features: ['Протокол за 1 минуту', 'Постановка задач', 'Контроль дедлайнов'],
    metric: 'До 6 ч экономии в неделю',
    cta: 'Автоматизировать записи',
  },
  {
    id: 'docs',
    index: '04',
    kind: 'docs',
    channel: 'PDF · Договоры · Счета',
    title: 'Агент для документов',
    brief: 'Читает, сверяет и собирает договоры, счета и коммерческие предложения.',
    detail:
      'Извлекает реквизиты из сканов и таблиц, проверяет условия на расхождения с вашими шаблонами и за секунды формирует готовые КП, акты и договоры без опечаток и ручного копирования.',
    features: ['Разбор PDF и сканов', 'Проверка рисков и реквизитов', 'Сборка по шаблону'],
    metric: '×10 скорость обработки',
    cta: 'Автоматизировать документы',
  },
  {
    id: 'crm',
    index: '05',
    kind: 'crm',
    channel: 'amoCRM · Bitrix24 · Воронка',
    title: 'Агент для CRM и продаж',
    brief: 'Заполняет карточки сделок, дожимает заявки и следит за воронкой.',
    detail:
      'Обновляет поля и статусы после каждого касания с клиентом, подсвечивает «зависшие» сделки и отправляет деликатные follow-up, поддерживая порядок в базе без ручной рутины менеджеров.',
    features: ['Автозаполнение карточек', 'Контроль этапов воронки', 'Умные follow-up'],
    metric: '+28% конверсия в сделку',
    cta: 'Автоматизировать CRM',
  },
  {
    id: 'analytics',
    index: '06',
    kind: 'analytics',
    channel: 'Таблицы · BI · Сводки',
    title: 'Агент для аналитики',
    brief: 'Собирает цифры из всех сервисов в понятные ежедневные сводки.',
    detail:
      'Объединяет данные из CRM, рекламы, кассы и таблиц в единую картину. Каждое утро присылает короткий отчёт по выручке, марже и аномалиям прямо в Telegram и отвечает на вопросы по цифрам.',
    features: ['Утренние сводки в Telegram', 'Поиск просадок и аномалий', 'Ответы по данным в чате'],
    metric: 'Отчёт за 10 секунд',
    cta: 'Автоматизировать аналитику',
  },
]

export function Agents({
  opacity,
  y,
  pointerEvents,
  onAutomate,
}: {
  opacity: MotionValue<number>
  y: MotionValue<number>
  pointerEvents: MotionValue<'auto' | 'none'>
  onAutomate: (agentTitle?: string) => void
}) {
  const [openId, setOpenId] = useState<string | null>(null)

  return (
    <motion.section className="agents" style={{ opacity, pointerEvents }} aria-label="Агенты">
      <motion.div className="agents-inner" style={{ y }}>
        <div className="agents-head">
          <div className="agents-head-main">
            <p className="agents-eyebrow">Каталог решений · 06 агентов</p>
            <h2>Наши агенты для экономии вашего времени</h2>
            <div className="rule" />
          </div>
          <p className="agents-sub">
            Каждый агент настраивается под ваши регламенты, стиль общения и внутренние сервисы. Выберите карточку,
            чтобы раскрыть сценарии и эффект.
          </p>
        </div>

        <LayoutGroup>
          <div className="agent-list">
            {AGENTS.map((agent) => (
              <AgentCard
                key={agent.id}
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
              />
            ))}
          </div>
        </LayoutGroup>
      </motion.div>
    </motion.section>
  )
}
