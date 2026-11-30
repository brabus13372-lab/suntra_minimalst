import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

export function FaqAccordion({ items }: { items: readonly { q: string; a: string }[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(0)

  return (
    <div className="faq-list">
      {items.map((item, idx) => {
        const open = openIndex === idx
        return (
          <div key={item.q} className={open ? 'faq-item open' : 'faq-item'}>
            <button
              type="button"
              className="faq-trigger"
              aria-expanded={open}
              onClick={() => setOpenIndex((prev) => (prev === idx ? null : idx))}
            >
              <span>{item.q}</span>
              <span className="faq-plus" aria-hidden="true">
                +
              </span>
            </button>

            <AnimatePresence initial={false}>
              {open && (
                <motion.div
                  className="faq-body"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                >
                  <p className="faq-answer">{item.a}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )
      })}
    </div>
  )
}
