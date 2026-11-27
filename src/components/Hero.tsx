import { motion, type MotionValue } from 'framer-motion'

export function Hero({ color, opacity }: { color: MotionValue<string>; opacity: MotionValue<number> }) {
  return (
    <motion.section className="hero" style={{ opacity }}>
      <motion.h1 style={{ color }}>
        Современные решения — экономия времени.
        <span>Suntra — современная автоматизация.</span>
      </motion.h1>
    </motion.section>
  )
}
