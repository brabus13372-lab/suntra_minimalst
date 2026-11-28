import { motion, type MotionValue } from 'framer-motion'

const METRICS = [
  { value: '24/7', label: 'без выходных и очередей' },
  { value: '< 5 сек', label: 'среднее время ответа' },
  { value: '100%', label: 'под ваши регламенты' },
]

export function Hero({ color, opacity }: { color: MotionValue<string>; opacity: MotionValue<number> }) {
  return (
    <motion.section className="hero" style={{ opacity }}>
      <motion.div className="hero-inner" style={{ color }}>
        <p className="hero-eyebrow">ИИ-агенты для бизнеса</p>
        <h1>
          Современные решения — экономия времени.
          <span>Suntra — современная автоматизация.</span>
        </h1>
        <p className="hero-lead">
          Проектируем и внедряем автономных агентов под ваши процессы: они берут на себя переписку, звонки,
          документы, CRM и отчётность — без расширения штата и потери качества.
        </p>
        <div className="hero-metrics" aria-label="Ключевые показатели">
          {METRICS.map((item) => (
            <div className="hero-metric" key={item.value}>
              <span className="hero-metric-value">{item.value}</span>
              <span className="hero-metric-label">{item.label}</span>
            </div>
          ))}
        </div>
      </motion.div>
      <motion.div className="hero-cue" style={{ color }} aria-hidden="true">
        <span className="hero-cue-line" />
        <span>Листайте вниз</span>
      </motion.div>
    </motion.section>
  )
}
