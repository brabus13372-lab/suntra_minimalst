import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

type Ripple = { id: number; x: number; y: number }
export type AgentKind = 'messages' | 'calls' | 'notes' | 'docs' | 'crm' | 'analytics'

function Icon({ kind }: { kind: AgentKind }) {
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
        <path d="M14 3.8V8.6H19M8.5 12.4h7M8.5 15.8h4.8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    )
  }

  if (kind === 'docs') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="4.5" y="4.5" width="11.5" height="15" rx="1.4" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path
          d="M16 8.2h2.2a1.3 1.3 0 0 1 1.3 1.3v9.2a1.3 1.3 0 0 1-1.3 1.3H9.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path d="M7.8 9.2h5M7.8 12.4h5M7.8 15.6h3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    )
  }

  if (kind === 'crm') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="6.5" cy="7" r="2.2" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="17.5" cy="7" r="2.2" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="12" cy="17.2" r="2.2" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path
          d="M8.7 7h6.6M7.7 8.9l3.2 6.3M16.3 8.9l-3.2 6.3"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    )
  }

  if (kind === 'analytics') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4.5 19.2h15" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <path
          d="M7.2 16V12M12 16V8.5M16.8 16V5.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    )
  }

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M5.5 16.5 3.8 19.2V6.8A1.8 1.8 0 0 1 5.6 5h12.8a1.8 1.8 0 0 1 1.8 1.8v7.9a1.8 1.8 0 0 1-1.8 1.8H5.5Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M8.2 9.4h7.6M8.2 12.6h4.8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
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
  index,
  kind,
  channel,
  title,
  brief,
  detail,
  features,
  metric,
  cta,
  open,
  dimmed,
  onToggle,
  onAutomate,
}: {
  index: string
  kind: AgentKind
  channel: string
  title: string
  brief: string
  detail: string
  features: string[]
  metric: string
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
      animate={{ opacity: dimmed ? 0.36 : 1 }}
      transition={{
        layout: { type: 'spring', stiffness: 280, damping: 30 },
        opacity: { duration: 0.35 },
      }}
    >
      <motion.button
        layout="position"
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

        <span className="card-top">
          <span className="card-meta">
            <span className="card-index">{index}</span>
            <span className="card-sep" aria-hidden="true" />
            <span className="card-channel">{channel}</span>
          </span>
          <span className="card-head-right">
            <span className="card-icon">
              <Icon kind={kind} />
            </span>
            <span className="card-plus" aria-hidden="true">
              <svg viewBox="0 0 16 16">
                <path d="M8 3.2v9.6M3.2 8h9.6" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
            </span>
          </span>
        </span>

        <span className="card-body">
          <span className="card-title">{title}</span>
          <span className="card-brief">{brief}</span>
        </span>
      </motion.button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            className="card-panel"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="card-panel-inner">
              <p className="card-detail">{detail}</p>
              <ul className="card-features">
                {features.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <div className="card-footer">
                <span className="card-metric">{metric}</span>
                <motion.button
                  type="button"
                  className="card-cta"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.14, duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                  onClick={onAutomate}
                >
                  {cta}
                  <span className="btn-arrow" aria-hidden="true">
                    →
                  </span>
                </motion.button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  )
}
