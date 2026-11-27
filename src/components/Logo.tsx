import { motion, type MotionValue } from 'framer-motion'

export function Logo({ blackOpacity, whiteOpacity }: { blackOpacity: MotionValue<number>; whiteOpacity: MotionValue<number> }) {
  return (
    <motion.div
      className="logo"
      initial={{ opacity: 0, x: -10, y: -8 }}
      animate={{ opacity: 1, x: 0, y: 0 }}
      transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1], delay: 0.15 }}
    >
      <motion.img src="/logo.png" alt="Suntra" style={{ opacity: blackOpacity }} />
      <motion.img className="logo-white" src="/logo.png" alt="" aria-hidden="true" style={{ opacity: whiteOpacity }} />
    </motion.div>
  )
}
