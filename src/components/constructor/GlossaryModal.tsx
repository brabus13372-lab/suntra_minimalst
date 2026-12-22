import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  GLOSSARY_CATEGORIES,
  GLOSSARY_TERMS,
  type GlossaryCategoryId,
} from '../../data/constructor'

export function GlossaryModal({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<GlossaryCategoryId>('all')

  useEffect(() => {
    if (!open) return
    const prevBodyOverflow = document.body.style.overflow
    const prevHtmlOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevBodyOverflow
      document.documentElement.style.overflow = prevHtmlOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open, onClose])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return GLOSSARY_TERMS.filter((item) => {
      const matchCat = category === 'all' || item.category === category
      if (!matchCat) return false
      if (!q) return true
      return (
        item.term.toLowerCase().includes(q) ||
        item.plainTitle.toLowerCase().includes(q) ||
        item.explanation.toLowerCase().includes(q)
      )
    })
  }, [category, query])

  return (
    <AnimatePresence>
      {open && (
        <div className="drawer-root" role="dialog" aria-modal="true" aria-label="Словарь терминов и API">
          <motion.div
            className="drawer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
          />

          <motion.div
            className="drawer-panel glossary-panel"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="drawer-head">
              <h2 className="glossary-title">Словарь терминов</h2>
              <button type="button" className="drawer-close" onClick={onClose} aria-label="Закрыть">
                ×
              </button>
            </div>

            <div className="glossary-toolbar">
              <input
                type="search"
                className="ctor-input"
                placeholder="Найти: Webhook, OAuth, On-premise, MCP..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Поиск термина"
              />

              <div className="ctor-chips ctor-chips--compact" role="group" aria-label="Категории терминов">
                {GLOSSARY_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    aria-pressed={category === cat.id}
                    className={category === cat.id ? 'ctor-tab-pill is-active' : 'ctor-tab-pill'}
                    onClick={() => setCategory(cat.id)}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="drawer-body glossary-list" data-lenis-prevent="">
              {filtered.length === 0 ? (
                <p className="glossary-empty">Ничего не найдено по запросу «{query}».</p>
              ) : (
                filtered.map((item) => (
                  <article key={item.id} className="glossary-item">
                    <div className="glossary-item-head">
                      <span className="glossary-term">{item.term}</span>
                      <span className="glossary-plain">{item.plainTitle}</span>
                    </div>
                    <p className="glossary-exp">{item.explanation}</p>
                  </article>
                ))
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
