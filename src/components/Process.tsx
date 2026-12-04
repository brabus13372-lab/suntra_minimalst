import { motion, type MotionValue } from 'framer-motion'
import { Link } from 'react-router-dom'
import { LeadForm } from './forms/LeadForm'

const STEPS = [
  { num: '01', title: 'Брифинг', text: 'Разбираем задачи и регламент' },
  { num: '02', title: 'Сборка', text: 'Обучаем за 5–10 дней' },
  { num: '03', title: 'Запуск', text: 'Подключаем и ведём 24/7' },
]

export function Process({
  opacity,
  y,
  pointerEvents,
  inactive,
  selectedAgent,
  initialNote,
  onClearAgent,
}: {
  opacity: MotionValue<number>
  y: MotionValue<number>
  pointerEvents: MotionValue<'auto' | 'none'>
  inactive: boolean
  selectedAgent: string | null
  initialNote?: string | null
  onClearAgent: () => void
}) {
  return (
    <motion.section
      className="process"
      style={{ opacity, pointerEvents }}
      aria-label="Персонализация"
      aria-hidden={inactive || undefined}
      inert={inactive || undefined}
    >
      <motion.div className="process-stack" style={{ y }}>
        <div className="plaque noise-surface">
          <p className="plaque-eyebrow">Индивидуальная разработка</p>
          <h2>Сила наших агентов — в персонализации</h2>
          <p className="plaque-lead">
            Опишите ваш процесс или прикрепите документ — мы настроим, обучим и подключим агента к вашим сервисам,
            а вы получите готовый результат без нагрузки на команду.
          </p>

          <div className="plaque-steps" aria-label="Этапы внедрения">
            {STEPS.map((step) => (
              <div className="plaque-step" key={step.num}>
                <span className="plaque-step-num">{step.num}</span>
                <span className="plaque-step-title">{step.title}</span>
                <span className="plaque-step-text">{step.text}</span>
              </div>
            ))}
          </div>

          <LeadForm
            source="home_process_form"
            submitLabel="Автоматизировать процесс"
            selectedAgent={selectedAgent}
            onClearAgent={onClearAgent}
            initialNote={initialNote}
            ideaRows={3}
            ideaLabel="Опишите задачу или прикрепите регламент"
            showTelegramAlt
            doneResetLabel="Отправить ещё одну задачу"
          />
        </div>

        <nav className="home-bottom-bar" aria-label="Разделы сайта">
          <Link to="/constructor">Конструктор</Link>
          <span className="home-bottom-sep" aria-hidden="true">
            ·
          </span>
          <Link to="/cases">Кейсы</Link>
          <span className="home-bottom-sep" aria-hidden="true">
            ·
          </span>
          <Link to="/process">Процесс и безопасность</Link>
          <span className="home-bottom-sep" aria-hidden="true">
            ·
          </span>
          <Link to="/roi">ROI-калькулятор</Link>
          <span className="home-bottom-sep" aria-hidden="true">
            ·
          </span>
          <Link to="/about">О нас</Link>
          <span className="home-bottom-sep" aria-hidden="true">
            ·
          </span>
          <Link to="/privacy">Политика</Link>
        </nav>
      </motion.div>
    </motion.section>
  )
}
