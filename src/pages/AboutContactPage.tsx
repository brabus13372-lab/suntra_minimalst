import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { LeadForm } from '../components/forms/LeadForm'
import { PageShell } from '../components/layout/PageShell'
import {
  ABOUT_PRINCIPLES,
  ABOUT_TEAM_POD,
  ABOUT_TRUST_LEDGER,
  ABOUT_TRUST_METRICS,
} from '../data/process'
import { SITE } from '../data/site'
import {
  loadConstructorDraft,
  type ConstructorDraftSnapshot,
} from '../services/constructorDraft'

export type AboutContactLocationState = {
  focusForm?: boolean
  agent?: string | null
  note?: string | null
  architectureBrief?: string | null
  architectureSummary?: string | null
  architectureJson?: string | null
  constructorDraft?: ConstructorDraftSnapshot | null
  ts?: number
} | null

const NEXT_STEPS = [
  { num: '01', text: 'Архитектор разбирает бриф и отвечает до 2 рабочих часов' },
  { num: '02', text: 'Подписываем NDA, фиксируем KPI и бюджет пилота' },
  { num: '03', text: 'Выводим агента в пилот за 5–10 дней' },
] as const

export function AboutContactPage() {
  const location = useLocation()
  const navState = location.state as AboutContactLocationState

  const [selectedAgent, setSelectedAgent] = useState<string | null>(navState?.agent ?? null)
  const [initialNote, setInitialNote] = useState<string | null>(navState?.note ?? null)
  const [architectureBrief, setArchitectureBrief] = useState<string | null>(
    navState?.architectureBrief ?? navState?.constructorDraft?.briefText ?? null,
  )
  const [architectureSummary, setArchitectureSummary] = useState<string | null>(
    navState?.architectureSummary ?? null,
  )
  const [architectureJson, setArchitectureJson] = useState<string | null>(
    navState?.architectureJson ?? navState?.constructorDraft?.jsonText ?? null,
  )
  const [constructorDraft, setConstructorDraft] = useState<ConstructorDraftSnapshot | null>(
    navState?.constructorDraft ?? null,
  )
  const [availableDraft, setAvailableDraft] = useState<ConstructorDraftSnapshot | null>(() => {
    if (navState?.constructorDraft || navState?.architectureBrief) return null
    return loadConstructorDraft()
  })

  useEffect(() => {
    const state = location.state as AboutContactLocationState
    if (state?.agent !== undefined) setSelectedAgent(state.agent)
    if (state?.note !== undefined) setInitialNote(state.note)
    if (state?.constructorDraft !== undefined) {
      setConstructorDraft(state.constructorDraft)
      if (state.constructorDraft) {
        setArchitectureBrief(state.constructorDraft.briefText)
        setArchitectureJson(state.constructorDraft.jsonText)
        setAvailableDraft(null)
      }
    }
    if (state?.architectureBrief !== undefined) setArchitectureBrief(state.architectureBrief)
    if (state?.architectureSummary !== undefined) setArchitectureSummary(state.architectureSummary)
    if (state?.architectureJson !== undefined) setArchitectureJson(state.architectureJson)

    if (!state?.constructorDraft && !state?.architectureBrief) {
      setAvailableDraft(loadConstructorDraft())
    }

    const shouldScrollToContact =
      location.hash === '#contact' ||
      Boolean(state?.focusForm || state?.architectureBrief || state?.constructorDraft || state?.note)

    if (shouldScrollToContact) {
      window.setTimeout(() => {
        const target = document.getElementById('contact')
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' })
          window.setTimeout(() => {
            const input = target.querySelector<HTMLInputElement>('input[name="name"]')
            input?.focus({ preventScroll: true })
          }, 340)
        }
      }, 60)
    }
  }, [location.hash, location.state])

  const handleAttachAvailableDraft = () => {
    if (!availableDraft) return
    setConstructorDraft(availableDraft)
    setArchitectureBrief(availableDraft.briefText)
    setArchitectureJson(availableDraft.jsonText)
    setArchitectureSummary(
      `${availableDraft.launchDaysLabel} · ${availableDraft.channelsCount} кан. · ${availableDraft.apiConnectorsCount} API · ${availableDraft.contourLabel}`,
    )
    if (availableDraft.agentTitle) {
      setSelectedAgent(availableDraft.agentTitle)
    }
    setAvailableDraft(null)
  }

  const handleClearBrief = () => {
    setArchitectureBrief(null)
    setArchitectureSummary(null)
    setArchitectureJson(null)
    setConstructorDraft(null)
    setAvailableDraft(loadConstructorDraft())
  }

  return (
    <PageShell>
      {/* 01 · Hero + Verified Trust Metrics */}
      <section className="page-section">
        <div className="page-container">
          <p className="page-eyebrow">О компании · B2B-инжиниринг</p>
          <h1 className="page-title">Инженерная автоматизация бизнес-процессов</h1>
          <p className="page-lead">
            Собираем ИИ-агентов как рабочие узлы вашей инфраструктуры: регламенты, аудит-логи и понятный ROI.
          </p>

          <div className="about-metrics-bar" aria-label="Ключевые гарантии Suntra">
            {ABOUT_TRUST_METRICS.map((item) => (
              <div key={item.value} className="about-metric-item">
                <span className="about-metric-val mono">{item.value}</span>
                <span className="about-metric-label">{item.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 02 · Engineering Pod & Legal/Compliance Ledger (Trust Core) */}
      <section className="page-section page-section--surface">
        <div className="page-container">
          <div className="section-head-row">
            <div>
              <p className="page-eyebrow">Команда и условия</p>
              <h2 className="section-heading">Выделенная команда и прозрачный договор</h2>
            </div>
            <p className="section-sub">
              Фиксируем KPI до старта, работаем по NDA и передаём вам весь контур и права.
            </p>
          </div>

          <div className="trust-split">
            <div className="trust-panel">
              <p className="trust-panel-eyebrow mono">Команда внедрения · 3 роли</p>
              <div className="trust-pod-list">
                {ABOUT_TEAM_POD.map((member) => (
                  <div key={member.code} className="trust-pod-row">
                    <span className="trust-pod-code mono">{member.code}</span>
                    <div>
                      <h3>{member.role}</h3>
                      <p>{member.responsibility}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="trust-panel">
              <p className="trust-panel-eyebrow mono">Договор и операционка</p>
              <dl className="trust-ledger">
                {ABOUT_TRUST_LEDGER.map((row) => (
                  <div key={row.label} className="trust-ledger-row">
                    <dt>{row.label}</dt>
                    <dd>{row.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </div>
      </section>

      {/* 03 · Principles */}
      <section className="page-section">
        <div className="page-container">
          <div className="section-head-row">
            <div>
              <p className="page-eyebrow">Правила работы</p>
              <h2 className="section-heading">Как мы строим корпоративных агентов</h2>
            </div>
          </div>

          <div className="principles-grid">
            {ABOUT_PRINCIPLES.map((item) => (
              <div key={item.index} className="principle-card">
                <span className="pipeline-num">{item.index}</span>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 04 · Contact & Constructor-Paired Brief Form */}
      <section className="page-section page-section--dark noise-surface" id="contact">
        <div className="page-container">
          <div className="contact-grid">
            <div>
              <p className="page-eyebrow">Контакты · Старт пилота</p>
              <h2 className="section-heading">Обсудить пилот</h2>
              <p className="page-lead">
                Оставьте бриф справа или напишите в Telegram — архитектор ответит до 2 часов и соберёт план пилота.
              </p>

              <ol className="contact-next-steps" aria-label="Что происходит после отправки заявки">
                {NEXT_STEPS.map((step) => (
                  <li key={step.num} className="contact-next-step">
                    <span className="mono">{step.num}</span>
                    <span>{step.text}</span>
                  </li>
                ))}
              </ol>

              <div className="contact-channels">
                <a
                  href={SITE.contacts.telegramUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="contact-channel-card"
                >
                  <span className="contact-channel-label">Telegram · Оперативный канал</span>
                  <span className="contact-channel-val mono">{SITE.contacts.telegramHandle} →</span>
                </a>
                <a href={`mailto:${SITE.contacts.email}`} className="contact-channel-card">
                  <span className="contact-channel-label">Электронная почта</span>
                  <span className="contact-channel-val mono">{SITE.contacts.email}</span>
                </a>
                {SITE.contacts.phone && (
                  <a
                    href={`tel:${SITE.contacts.phone.replace(/[^\d+]/g, '')}`}
                    className="contact-channel-card"
                  >
                    <span className="contact-channel-label">Телефон</span>
                    <span className="contact-channel-val mono">{SITE.contacts.phone}</span>
                  </a>
                )}
                <div className="contact-channel-card">
                  <span className="contact-channel-label">География</span>
                  <span className="contact-channel-val">{SITE.contacts.location}</span>
                </div>
              </div>
            </div>

            <div className="contact-form-panel">
              <div className="contact-form-head">
                <p className="plaque-eyebrow" style={{ marginBottom: '0.35rem' }}>
                  {architectureBrief ? 'Сборка из конструктора прикреплена' : 'Заявка на пилот'}
                </p>
                <h3>{architectureBrief ? 'Параметры запуска' : 'Короткий бриф'}</h3>
              </div>

              <LeadForm
                source={architectureBrief ? 'constructor_to_about_brief' : 'about_contact_brief'}
                submitLabel="Отправить бриф"
                selectedAgent={selectedAgent}
                onClearAgent={() => setSelectedAgent(null)}
                showAgentSelect
                showConstructorBridge
                initialNote={initialNote}
                architectureBrief={architectureBrief}
                architectureSummary={architectureSummary}
                architectureJson={architectureJson}
                constructorDraft={constructorDraft}
                availableDraft={availableDraft}
                onAttachAvailableDraft={handleAttachAvailableDraft}
                onClearBrief={handleClearBrief}
                ideaRows={3}
                ideaLabel={
                  architectureBrief
                    ? 'Комментарий к запуску (опционально)'
                    : 'Задача и ваш стек'
                }
                ideaPlaceholder={
                  architectureBrief
                    ? 'Сроки, объём обращений или особенности контура...'
                    : 'Каналы, CRM/1С и что нужно автоматизировать...'
                }
                doneResetLabel="Отправить ещё запрос"
              />
            </div>
          </div>
        </div>
      </section>
    </PageShell>
  )
}
