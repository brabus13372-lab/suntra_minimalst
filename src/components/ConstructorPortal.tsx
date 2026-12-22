import { useRef, useState, type PointerEvent } from 'react'
import { motion, useMotionValue, useReducedMotion, useSpring, type MotionValue } from 'framer-motion'

export function ConstructorPortal({
  opacity,
  y,
  pointerEvents,
  inactive,
  isDiving,
  onHoverChange,
  onEnter,
}: {
  opacity: MotionValue<number>
  y: MotionValue<number>
  pointerEvents: MotionValue<'auto' | 'none'>
  inactive: boolean
  isDiving: boolean
  onHoverChange: (hovered: boolean) => void
  onEnter: () => void
}) {
  const prefersReducedMotion = useReducedMotion()
  const btnRef = useRef<HTMLButtonElement>(null)
  const rawX = useMotionValue(0)
  const rawY = useMotionValue(0)
  const springX = useSpring(rawX, { stiffness: 260, damping: 20, mass: 0.45 })
  const springY = useSpring(rawY, { stiffness: 260, damping: 20, mass: 0.45 })
  const [hovered, setHovered] = useState(false)

  const handlePointerEnter = () => {
    if (isDiving) return
    setHovered(true)
    onHoverChange(true)
  }

  const handlePointerLeave = () => {
    setHovered(false)
    rawX.set(0)
    rawY.set(0)
    if (btnRef.current) {
      btnRef.current.style.setProperty('--gx', '50%')
      btnRef.current.style.setProperty('--gy', '50%')
    }
    onHoverChange(false)
  }

  const handlePointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    if (isDiving || prefersReducedMotion || event.pointerType === 'touch') return
    const btn = btnRef.current
    if (!btn) return
    const rect = btn.getBoundingClientRect()
    const relX = (event.clientX - rect.left) / rect.width
    const relY = (event.clientY - rect.top) / rect.height
    btn.style.setProperty('--gx', `${Math.round(relX * 100)}%`)
    btn.style.setProperty('--gy', `${Math.round(relY * 100)}%`)
    rawX.set((relX - 0.5) * 14)
    rawY.set((relY - 0.5) * 10)
  }

  return (
    <motion.section
      className="portal"
      style={{ opacity, pointerEvents: isDiving ? 'none' : pointerEvents }}
      aria-label="Конструктор агента"
      aria-hidden={inactive || isDiving || undefined}
      inert={inactive || isDiving || undefined}
    >
      <motion.div
        className="portal-inner"
        style={{ y }}
        animate={
          isDiving
            ? { opacity: 0, scale: prefersReducedMotion ? 1 : 0.94 }
            : { opacity: 1, scale: 1 }
        }
        transition={{ duration: prefersReducedMotion ? 0.12 : 0.34, ease: [0.22, 1, 0.36, 1] }}
      >
        <p className="portal-eyebrow mono">02 · ИНТЕРАКТИВНЫЙ КОНСТРУКТОР</p>
        <h2 className="portal-title">Соберите архитектуру своего агента</h2>
        <p className="portal-sub">
          Каналы, база знаний, API-коннекторы, guardrails и живой тест-драйв в единой схеме.
        </p>

        <div className="portal-cta-wrap">
          <span className={hovered ? 'portal-orbit is-active' : 'portal-orbit'} aria-hidden="true" />
          <motion.button
            ref={btnRef}
            type="button"
            className={hovered ? 'portal-btn is-hovered' : 'portal-btn'}
            style={prefersReducedMotion ? undefined : { x: springX, y: springY }}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
            onPointerEnter={handlePointerEnter}
            onPointerLeave={handlePointerLeave}
            onPointerMove={handlePointerMove}
            onFocus={handlePointerEnter}
            onBlur={handlePointerLeave}
            onClick={onEnter}
          >
            <span className="portal-btn-label">Конструктор агента</span>
            <span className="portal-btn-arrow btn-arrow" aria-hidden="true">
              →
            </span>
          </motion.button>
        </div>
      </motion.div>
    </motion.section>
  )
}
