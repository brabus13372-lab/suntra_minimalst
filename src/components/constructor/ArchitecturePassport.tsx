import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  buildArchitectureBriefText,
  buildArchitectureSpecJson,
  getPresetById,
  type AgentConfig,
  type ArchitecturePassportData,
} from '../../data/constructor'
import { SITE } from '../../data/site'
import { buildLeadMailto, buildLeadTelegramUrl } from '../../services/leadSubmit'

export type DrawerTab = 'launch' | 'brief' | 'json'

function useCopyAction() {
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    }
  }, [])

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      timerRef.current = window.setTimeout(() => {
        setCopiedKey(null)
        timerRef.current = null
      }, 2000)
    } catch {
      // Clipboard unavailable
    }
  }

  return { copiedKey, copyText }
}

export function LaunchDrawer({
  open,
  initialTab,
  onClose,
  onLaunch,
  config,
  passport,
}: {
  open: boolean
  initialTab: DrawerTab
  onClose: () => void
  onLaunch: () => void
  config: AgentConfig
  passport: ArchitecturePassportData
}) {
  const [tab, setTab] = useState<DrawerTab>(initialTab)
  const { copiedKey, copyText } = useCopyAction()

  useEffect(() => {
    if (open) setTab(initialTab)
  }, [open, initialTab])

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

  const briefText = useMemo(() => buildArchitectureBriefText(config, passport), [config, passport])
  const jsonText = useMemo(() => buildArchitectureSpecJson(config, passport), [config, passport])

  const presetTitle =
    config.presetId === 'custom'
      ? 'Конструктор агента'
      : `Конструктор · ${getPresetById(config.presetId)?.title ?? 'ИИ-агент'}`

  const leadPayload = useMemo(
    () => ({
      name: '',
      contact: '',
      idea: 'Собранный агент из конструктора Suntra.',
      selectedAgent: presetTitle,
      source: 'constructor_spec_drawer',
      file: null,
      architectureBrief: briefText,
    }),
    [briefText, presetTitle],
  )

  const mailtoHref = useMemo(() => buildLeadMailto(SITE.contacts.email, leadPayload), [leadPayload])
  const telegramHref = useMemo(
    () => buildLeadTelegramUrl(SITE.contacts.telegramUrl, leadPayload),
    [leadPayload],
  )

  return (
    <AnimatePresence>
      {open && (
        <div className="drawer-root" role="dialog" aria-modal="true" aria-label="Запуск агента и спецификация">
          <motion.div
            className="drawer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
          />

          <motion.div
            className="drawer-panel"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="drawer-head">
              <div className="drawer-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'launch'}
                  className={tab === 'launch' ? 'drawer-tab is-active' : 'drawer-tab'}
                  onClick={() => setTab('launch')}
                >
                  Запуск
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'brief'}
                  className={tab === 'brief' ? 'drawer-tab is-active' : 'drawer-tab'}
                  onClick={() => setTab('brief')}
                >
                  Бриф
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'json'}
                  className={tab === 'json' ? 'drawer-tab is-active' : 'drawer-tab'}
                  onClick={() => setTab('json')}
                >
                  JSON
                </button>
              </div>

              <button type="button" className="drawer-close" onClick={onClose} aria-label="Закрыть">
                ×
              </button>
            </div>

            <div className="drawer-body" data-lenis-prevent="">
              {tab === 'launch' && (
                <div className="drawer-launch">
                  <div className="drawer-metrics">
                    <div className="drawer-metric">
                      <span className="drawer-metric-label">Запуск</span>
                      <span className="drawer-metric-val">{passport.launchDaysLabel}</span>
                    </div>
                    <div className="drawer-metric">
                      <span className="drawer-metric-label">Каналы</span>
                      <span className="drawer-metric-val">{passport.channelsCount}</span>
                    </div>
                    <div className="drawer-metric">
                      <span className="drawer-metric-label">Сервисы</span>
                      <span className="drawer-metric-val">{passport.apiConnectorsCount} API</span>
                    </div>
                    <div className="drawer-metric">
                      <span className="drawer-metric-label">Контур</span>
                      <span className="drawer-metric-val">{passport.contourLabel}</span>
                    </div>
                  </div>

                  {passport.warnings.length > 0 && (
                    <div className="drawer-warnings" role="status" aria-label="Предупреждения конфигурации">
                      <span className="ctor-label">Обратите внимание</span>
                      <ul className="drawer-warnings-list">
                        {passport.warnings.map((warning) => (
                          <li key={warning} className="drawer-warning-item">
                            <span className="drawer-warning-icon" aria-hidden="true">
                              !
                            </span>
                            <span>{warning}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="drawer-checklist">
                    <span className="ctor-label">Для старта пилота</span>
                    <ul>
                      {passport.checklist.map((item) => (
                        <li key={item.id}>
                          <span className="drawer-check-bullet" aria-hidden="true">
                            {item.required ? '●' : '○'}
                          </span>
                          <div className="drawer-check-text">
                            <span className="drawer-check-label">{item.label}</span>
                            {item.detail && <span className="drawer-check-detail">{item.detail}</span>}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button type="button" className="drawer-black-btn drawer-launch-full" onClick={onLaunch}>
                    Перейти к запуску и форме заявки
                    <span className="btn-arrow" aria-hidden="true">
                      →
                    </span>
                  </button>

                  <div className="drawer-quick-row">
                    <a
                      href={telegramHref}
                      target="_blank"
                      rel="noreferrer"
                      className="drawer-ghost-btn"
                      onClick={() => {
                        void copyText('tg', briefText)
                      }}
                    >
                      {copiedKey === 'tg' ? 'Скопировано · Telegram →' : 'Telegram →'}
                    </a>
                    <a href={mailtoHref} className="drawer-ghost-btn">
                      Email
                    </a>
                    <button
                      type="button"
                      className="drawer-ghost-btn"
                      onClick={() => copyText('brief-btn', briefText)}
                    >
                      {copiedKey === 'brief-btn' ? 'Скопировано ✓' : 'Копировать'}
                    </button>
                  </div>
                </div>
              )}

              {(tab === 'brief' || tab === 'json') && (
                <div className="drawer-spec">
                  <div className="drawer-spec-bar">
                    <button type="button" className="drawer-black-btn" onClick={onLaunch}>
                      Запустить агента →
                    </button>
                    <button
                      type="button"
                      className="drawer-ghost-btn"
                      onClick={() => copyText(tab, tab === 'brief' ? briefText : jsonText)}
                    >
                      {copiedKey === tab ? 'Скопировано ✓' : 'Копировать'}
                    </button>
                    <a href={mailtoHref} className="drawer-ghost-btn">
                      Email
                    </a>
                    <a
                      href={telegramHref}
                      target="_blank"
                      rel="noreferrer"
                      className="drawer-ghost-btn"
                      onClick={() => {
                        void copyText('tg-spec', briefText)
                      }}
                    >
                      Telegram →
                    </a>
                  </div>

                  <pre className="drawer-code" tabIndex={0}>
                    {tab === 'brief' ? briefText : jsonText}
                  </pre>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
