import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import type { AgentKind } from '../data/agents'

type Pulse = { id: number; x: number; y: number }

export function AgentIcon({ kind }: { kind: AgentKind }) {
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
        <path
          d="M14 3.8V8.6H19M8.5 12.4h7M8.5 15.8h4.8"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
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
        <path
          d="M7.8 9.2h5M7.8 12.4h5M7.8 15.6h3"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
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

export function AgentCard({
  id,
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
  onHoverChange,
}: {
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
  open: boolean
  dimmed: boolean
  onToggle: () => void
  onAutomate: () => void
  onHoverChange?: (hovering: boolean) => void
}) {
  const [pulse, setPulse] = useState<Pulse | null>(null)
  const cardRef = useRef<HTMLElement | null>(null)
  const rectRef = useRef<DOMRect | null>(null)
  const rafRef = useRef<number | null>(null)
  const pendingCoordsRef = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    rectRef.current = null
  }, [open])

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
    }
  }, [])

  const handlePointerEnter = (event: PointerEvent<HTMLElement>) => {
    rectRef.current = event.currentTarget.getBoundingClientRect()
    onHoverChange?.(true)
  }

  const handlePointerMove = (event: PointerEvent<HTMLElement>) => {
    if (!rectRef.current) {
      rectRef.current = event.currentTarget.getBoundingClientRect()
    }
    const rect = rectRef.current
    pendingCoordsRef.current = {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    }
    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null
        const el = cardRef.current
        const coords = pendingCoordsRef.current
        if (el && coords) {
          el.style.setProperty('--mx', `${coords.x}px`)
          el.style.setProperty('--my', `${coords.y}px`)
        }
      })
    }
  }

  const handlePointerLeave = () => {
    rectRef.current = null
    pendingCoordsRef.current = null
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    onHoverChange?.(false)
  }

  return (
    <motion.article
      ref={cardRef}
      layout
      className={open ? 'card open' : 'card'}
      animate={{ opacity: dimmed ? 0.82 : 1 }}
      transition={{
        layout: { type: 'spring', stiffness: 280, damping: 30 },
        opacity: { duration: 0.32 },
      }}
      onPointerMove={handlePointerMove}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
    >
      <motion.button
        layout="position"
        type="button"
        className="card-hit"
        aria-expanded={open}
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect()
          setPulse({
            id: performance.now(),
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
          })
          onToggle()
        }}
      >
        <AnimatePresence>
          {pulse && (
            <span className="card-pulse-layer" key={pulse.id} aria-hidden="true">
              <motion.span
                className="card-pulse-ring"
                style={{ left: pulse.x, top: pulse.y }}
                initial={{ scale: 0.4, opacity: 0.55 }}
                animate={{ scale: 11, opacity: 0 }}
                transition={{ duration: 0.62, ease: [0.16, 0.72, 0.28, 1] }}
                onAnimationComplete={() => setPulse((current) => (current?.id === pulse.id ? null : current))}
              />
            </span>
          )}
        </AnimatePresence>

        <span className="card-top">
          <span className="card-meta">
            <span className="card-index">{index}</span>
            <span className="card-sep" aria-hidden="true" />
            <span className="card-channel">{channel}</span>
          </span>
          <span className="card-head-right">
            <span className="card-icon">
              <AgentIcon kind={kind} />
            </span>
            <span className="card-plus" aria-hidden="true">
              <svg viewBox="0 0 16 16">
                <path
                  d="M8 3.2v9.6M3.2 8h9.6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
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
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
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
                <div className="card-footer-actions">
                  <Link to={`/agents/${id}`} className="card-detail-link">
                    Подробнее
                    <span className="btn-arrow" aria-hidden="true">
                      →
                    </span>
                  </Link>
                  <motion.button
                    type="button"
                    className="card-cta"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.12, duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                    onClick={onAutomate}
                  >
                    {cta}
                    <span className="btn-arrow" aria-hidden="true">
                      →
                    </span>
                  </motion.button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  )
}
