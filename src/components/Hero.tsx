import { motion, type MotionValue } from 'framer-motion'

const METRICS = [
  { value: '24/7', label: 'без выходных и очередей' },
  { value: '< 5 сек', label: 'среднее время ответа' },
  { value: '100%', label: 'под ваши регламенты' },
]

export function Hero({
  color,
  opacity,
  inactive,
  onDiscuss,
  onExploreConstructor,
}: {
  color: MotionValue<string>
  opacity: MotionValue<number>
  inactive: boolean
  onDiscuss: () => void
  onExploreConstructor: () => void
}) {
  return (
    <motion.section
      className="hero"
      style={{ opacity }}
      aria-label="Введение"
      aria-hidden={inactive || undefined}
      inert={inactive || undefined}
    >
      <motion.div className="hero-inner" style={{ color }}>
        <p className="hero-eyebrow">
          <span className="hero-eyebrow-dot" aria-hidden="true" />
          ИИ-агенты для бизнеса
        </p>
        <h1>
          Автономные ИИ-агенты для вашего бизнеса.
          <span>Suntra берёт рутину на себя.</span>
        </h1>
        <p className="hero-lead">
          Проектируем и внедряем агентов под ваши процессы: они ведут переписку, звонки, встречи, документы, CRM и
          отчётность — без расширения штата и потери качества.
        </p>
        <div className="hero-actions">
          <button type="button" className="hero-btn-primary" onClick={onDiscuss}>
            Обсудить задачу
            <span className="btn-arrow" aria-hidden="true">
              →
            </span>
          </button>
          <button type="button" className="hero-btn-secondary" onClick={onExploreConstructor}>
            Конструктор агента
          </button>
        </div>
        <div className="hero-metrics" aria-label="Ключевые показатели">
          {METRICS.map((item) => (
            <div className="hero-metric" key={item.value}>
              <span className="hero-metric-value">{item.value}</span>
              <span className="hero-metric-label">{item.label}</span>
            </div>
          ))}
        </div>
      </motion.div>
      <motion.button
        type="button"
        className="hero-cue"
        style={{ color }}
        onClick={onExploreConstructor}
        aria-label="Перейти к конструктору агента"
      >
        <span className="hero-cue-line" aria-hidden="true" />
        <span>Листайте вниз</span>
      </motion.button>
    </motion.section>
  )
}
