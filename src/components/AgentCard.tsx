import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

type Ripple = { id: number; x: number; y: number }
type Kind = 'messages' | 'calls' | 'notes'

function Icon({ kind }: { kind: Kind }) {
  if (kind === 'calls') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M8.2 4.8h2.1l1.2 3-1.5 1.1a12 12 0 0 0 5.1 5.1l1.1-1.5 3 1.2v2.1c0 .7-.5 1.3-1.2 1.4A14.2 14.2 0 0 1 4.8 6c.1-.7.7-1.2 1.4-1.2Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
    )
  }

  if (kind === 'notes') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M7 3.8h7.2L19 8.6V20a1.2 1.2 0 0 1-1.2 1.2H7A1.2 1.2 0 0 1 5.8 20V5A1.2 1.2 0 0 1 7 3.8Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <path d="M14 3.8V8.6H19M8.2 12.2h7.6M8.2 15.6h5.2" fill="none" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    )
  }

  return (
    <>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3.2" y="5.2" width="17.6" height="13.6" rx="1.4" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M4 7.2 12 13l8-5.8" fill="none" stroke="currentColor" strokeWidth="1.5" />
      </svg>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M6 16.8 4.2 19.2V7.4A1.6 1.6 0 0 1 5.8 5.8h10.2A1.6 1.6 0 0 1 17.6 7.4v6.2a1.6 1.6 0 0 1-1.6 1.6H6Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
    </>
  )
}

function RippleBurst({ x, y, onDone }: { x: number; y: number; onDone: () => void }) {
  return (
    <span className="ripples">
      <motion.span
        className="ripple-wash"
        style={{ left: x, top: y }}
        initial={{ scale: 0.2, opacity: 0.45 }}
        animate={{ scale: 18, opacity: 0 }}
        transition={{ duration: 1.05, ease: [0.16, 0.72, 0.28, 1] }}
      />
      {[0, 1, 2].map((index) => (
        <motion.span
          key={index}
          className="ripple"
          style={{ left: x, top: y }}
          initial={{ scale: 0.15, opacity: 0.7 }}
          animate={{ scale: 10 + index * 3, opacity: 0 }}
          transition={{ duration: 0.95, delay: index * 0.07, ease: [0.15, 0.7, 0.25, 1] }}
          onAnimationComplete={index === 2 ? onDone : undefined}
        />
      ))}
    </span>
  )
}

export function AgentCard({
  kind,
  title,
  brief,
  detail,
  cta,
  open,
  dimmed,
  onToggle,
  onAutomate,
}: {
  kind: Kind
  title: string
  brief: string
  detail: string
  cta: string
  open: boolean
  dimmed: boolean
  onToggle: () => void
  onAutomate: () => void
}) {
  const [ripples, setRipples] = useState<Ripple[]>([])

  return (
    <motion.article
      layout
      className={open ? 'card open' : 'card'}
      animate={{ opacity: dimmed ? 0.38 : 1 }}
      transition={{
        layout: { type: 'spring', stiffness: 280, damping: 30 },
        opacity: { duration: 0.35 },
      }}
    >
      <button
        type="button"
        className="card-hit"
        aria-expanded={open}
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect()
          const id = performance.now()
          setRipples((list) => [...list.slice(-2), { id, x: event.clientX - rect.left, y: event.clientY - rect.top }])
          onToggle()
        }}
      >
        <AnimatePresence>
          {ripples.map((ripple) => (
            <RippleBurst
              key={ripple.id}
              x={ripple.x}
              y={ripple.y}
              onDone={() => setRipples((list) => list.filter((item) => item.id !== ripple.id))}
            />
          ))}
        </AnimatePresence>
        <span className="card-icons">
          <Icon kind={kind} />
        </span>
        <span className="card-title">{title}</span>
        <span className="card-brief">{brief}</span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            className="card-panel"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          >
            <p>{detail}</p>
            <motion.button
              type="button"
              className="card-cta"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.14, duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              onClick={onAutomate}
            >
              {cta}
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  )
}
