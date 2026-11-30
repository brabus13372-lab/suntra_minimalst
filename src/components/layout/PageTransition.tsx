import { useEffect, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'

export function PageTransition({ title, children }: { title?: string; children: ReactNode }) {
  const prefersReducedMotion = useReducedMotion()

  useEffect(() => {
    if (title) {
      document.title = title
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
  }, [title])

  return (
    <>
      {!prefersReducedMotion && (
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
        transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      >
        {children}
      </motion.div>
    </>
  )
}
