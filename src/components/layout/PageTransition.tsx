import { useEffect, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { useLocation } from 'react-router-dom'

export function PageTransition({
  title,
  dark = false,
  children,
}: {
  title?: string
  dark?: boolean
  children: ReactNode
}) {
  const location = useLocation()
  const prefersReducedMotion = useReducedMotion()
  const fromSphereDive = Boolean((location.state as { fromSphereDive?: boolean } | null)?.fromSphereDive)

  useEffect(() => {
    if (title) {
      document.title = title
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
  }, [title])

  useEffect(() => {
    if (!dark) return
    const prevHtmlBg = document.documentElement.style.backgroundColor
    const prevBodyBg = document.body.style.backgroundColor
    document.documentElement.style.backgroundColor = '#050505'
    document.body.style.backgroundColor = '#050505'
    return () => {
      document.documentElement.style.backgroundColor = prevHtmlBg
      document.body.style.backgroundColor = prevBodyBg
    }
  }, [dark])

  const skipCurtain = prefersReducedMotion || fromSphereDive

  return (
    <>
      {!skipCurtain && (
        <motion.div
          className="page-transition-curtain"
          initial={{ scaleY: 1 }}
          animate={{ scaleY: 0 }}
          exit={{ scaleY: 1 }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          style={{ transformOrigin: 'top center' }}
          aria-hidden="true"
        />
      )}
      <motion.div
        initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0.01 }}
        animate={{ opacity: 1 }}
        exit={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
        transition={
          prefersReducedMotion
            ? { duration: 0 }
            : { duration: fromSphereDive ? 0.42 : 0.28, ease: [0.22, 1, 0.36, 1] }
        }
      >
        {children}
      </motion.div>
    </>
  )
}
