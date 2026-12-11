import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { CONSTRUCTOR_PRESETS } from '../../data/constructor'
import { SITE } from '../../data/site'
import type { ConstructorDraftSnapshot } from '../../services/constructorDraft'
import {
  buildLeadMailto,
  buildLeadTelegramUrl,
  buildLeadText,
  formatFileSize,
  IS_REMOTE_LEAD_ENABLED,
  MAX_ATTACHMENT_BYTES,
  submitLead,
  type LeadPayload,
} from '../../services/leadSubmit'

const AGENT_CHIP_SHORT: Record<string, string> = {
  messages: 'Сообщения',
  calls: 'Звонки',
  notes: 'Встречи',
  docs: 'Документы',
  crm: 'CRM и продажи',
  analytics: 'Аналитика',
}

export type LeadFormProps = {
  source: string
  submitLabel: string
  selectedAgent?: string | null
  onClearAgent?: () => void
  showAgentSelect?: boolean
  initialNote?: string | null
  architectureBrief?: string | null
  architectureSummary?: string | null
  architectureJson?: string | null
  constructorDraft?: ConstructorDraftSnapshot | null
  availableDraft?: ConstructorDraftSnapshot | null
  onAttachAvailableDraft?: () => void
  onClearBrief?: () => void
  showConstructorBridge?: boolean
  ideaRows?: number
  ideaLabel?: string
  ideaPlaceholder?: string
  showTelegramAlt?: boolean
  doneResetLabel?: string
}

type FieldErrors = {
  name?: string
  contact?: string
  consent?: string
}

type TelegramHandoff = {
  message: string
  payload: LeadPayload
  telegramUrl: string
}

export function LeadForm({
  source,
  submitLabel,
  selectedAgent = null,
  onClearAgent,
  showAgentSelect = false,
  initialNote = null,
  architectureBrief = null,
  architectureSummary = null,
  architectureJson = null,
  constructorDraft = null,
  availableDraft = null,
  onAttachAvailableDraft,
  onClearBrief,
  showConstructorBridge = false,
  ideaRows = 3,
  ideaLabel = 'Опишите задачу или прикрепите регламент',
  ideaPlaceholder,
  showTelegramAlt = false,
  doneResetLabel = 'Отправить ещё одну заявку',
}: LeadFormProps) {
  const uid = useId()
  const nameId = `${uid}-name`
  const nameErrorId = `${uid}-name-error`
  const contactId = `${uid}-contact`
  const contactErrorId = `${uid}-contact-error`
  const ideaId = `${uid}-idea`
  const fileId = `${uid}-file`
  const consentId = `${uid}-consent`
  const consentErrorId = `${uid}-consent-error`

  const matchedPresetTitle =
    selectedAgent && CONSTRUCTOR_PRESETS.some((p) => p.title === selectedAgent) ? selectedAgent : ''

  const [name, setName] = useState('')
  const [contact, setContact] = useState('')
  const [agentChoice, setAgentChoice] = useState(matchedPresetTitle)
  const [idea, setIdea] = useState(initialNote ?? '')
  const [consent, setConsent] = useState(false)
  const [attachedFile, setAttachedFile] = useState<File | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [sentMessage, setSentMessage] = useState<string | null>(null)
  const [telegramHandoff, setTelegramHandoff] = useState<TelegramHandoff | null>(null)
  const [briefExpanded, setBriefExpanded] = useState(false)
  const [copied, setCopied] = useState(false)

  const fileRef = useRef<HTMLInputElement | null>(null)
  const copyTimerRef = useRef<number | null>(null)

  useEffect(() => {
    if (initialNote) {
      setIdea(initialNote)
    }
  }, [initialNote])

  useEffect(() => {
    if (selectedAgent && CONSTRUCTOR_PRESETS.some((p) => p.title === selectedAgent)) {
      setAgentChoice(selectedAgent)
    }
  }, [selectedAgent])

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null
    if (file && file.size > MAX_ATTACHMENT_BYTES) {
      setFormError('Файл больше 10 МБ. Пожалуйста, выберите документ до 10 МБ.')
      if (fileRef.current) fileRef.current.value = ''
      setAttachedFile(null)
      return
    }
    setFormError('')
    setAttachedFile(file)
  }

  function clearFile() {
    setAttachedFile(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  async function onCopyBrief() {
    if (!telegramHandoff) return
    const text = buildLeadText(telegramHandoff.payload)
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false)
        copyTimerRef.current = null
      }, 2500)
    } catch {
      setFormError('Не удалось скопировать текст автоматически. Выберите отправку через Telegram или Email.')
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return

    const form = event.currentTarget
    const data = new FormData(form)

    // Honeypot check against basic spam bots
    const honeypot = String(data.get('company_website') ?? '').trim()
    if (honeypot) {
      setSentMessage('Заявка принята. Свяжемся с вами в ближайшее время.')
      return
    }

    const trimmedName = name.trim()
    const trimmedContact = contact.trim()

    const nextErrors: FieldErrors = {}
    if (!trimmedName) {
      nextErrors.name = 'Укажите ваше имя.'
    }
    if (!trimmedContact) {
      nextErrors.contact = 'Укажите почту, телефон или Telegram.'
    }
    if (!consent) {
      nextErrors.consent = 'Подтвердите согласие на обработку персональных данных.'
    }

    if (nextErrors.name || nextErrors.contact || nextErrors.consent) {
      setFieldErrors(nextErrors)
      setFormError('')
      return
    }

    setFieldErrors({})
    setFormError('')

    const payload: LeadPayload = {
      name: trimmedName,
      contact: trimmedContact,
      idea: idea.trim(),
      selectedAgent: architectureBrief
        ? selectedAgent || constructorDraft?.agentTitle || 'Собранный агент из конструктора'
        : showAgentSelect
          ? agentChoice || selectedAgent || null
          : selectedAgent,
      source,
      file: attachedFile,
      architectureBrief: architectureBrief ?? undefined,
      architectureJson: architectureJson ?? undefined,
    }

    if (!IS_REMOTE_LEAD_ENABLED) {
      const telegramUrl = buildLeadTelegramUrl(SITE.contacts.telegramUrl, payload)
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(buildLeadText(payload)).catch(() => {})
      }
      window.open(telegramUrl, '_blank', 'noopener,noreferrer')
      setTelegramHandoff({
        message: 'Бриф сформирован для передачи через Telegram. Если приложение не открылось, воспользуйтесь кнопками ниже.',
        payload,
        telegramUrl,
      })
      setCopied(false)
      return
    }

    setSubmitting(true)
    const result = await submitLead(payload)
    setSubmitting(false)

    if (!result.ok) {
      if (result.code === 'unconfigured') {
        const telegramUrl = buildLeadTelegramUrl(SITE.contacts.telegramUrl, payload)
        setTelegramHandoff({ message: result.error, payload, telegramUrl })
        setCopied(false)
        return
      }
      setFormError(result.error)
      return
    }

    setSentMessage(result.message)
    setName('')
    setContact('')
    setAgentChoice('')
    setIdea('')
    setConsent(false)
    clearFile()
  }

  if (telegramHandoff) {
    const mailtoHref = buildLeadMailto(SITE.contacts.email, telegramHandoff.payload)
    return (
      <div className="process-done-box" role="status">
        <p className="process-done">{telegramHandoff.message}</p>
        <p className="process-done-meta">
          Текст запроса подготовлен для отправки в Telegram
          {telegramHandoff.payload.file
            ? ` (файл «${telegramHandoff.payload.file.name}» необходимо прикрепить в диалоге вручную).`
            : ' — подтвердите отправку в открывшемся окне либо воспользуйтесь корпоративной почтой.'}
        </p>
        <div className="process-done-actions">
          <a
            href={telegramHandoff.telegramUrl}
            target="_blank"
            rel="noreferrer"
            className="process-submit"
          >
            Открыть Telegram с брифом
            <span className="btn-arrow" aria-hidden="true">
              →
            </span>
          </a>
          <a href={mailtoHref} className="process-reset">
            Отправить по Email
          </a>
          <button type="button" className="process-reset" onClick={onCopyBrief}>
            {copied ? 'Скопировано ✓' : 'Скопировать бриф'}
          </button>
          <button
            type="button"
            className="process-reset"
            onClick={() => {
              setTelegramHandoff(null)
              setCopied(false)
              setFormError('')
            }}
          >
            Редактировать форму
          </button>
        </div>
        {formError && (
          <p className="process-error" role="alert" style={{ marginTop: '0.65rem' }}>
            {formError}
          </p>
        )}
      </div>
    )
  }

  if (sentMessage) {
    return (
      <div className="process-done-box" role="status">
        <p className="process-done">{sentMessage}</p>
        <p className="process-done-meta">
          Для оперативного согласования можно также направить сообщение в Telegram ({SITE.contacts.telegramHandle}).
        </p>
        <div className="process-done-actions">
          <button
            type="button"
            className="process-reset"
            onClick={() => {
              setSentMessage(null)
              setFormError('')
            }}
          >
            {doneResetLabel}
          </button>
          {showTelegramAlt && (
            <a
              href={SITE.contacts.telegramUrl}
              target="_blank"
              rel="noreferrer"
              className="process-reset"
            >
              Открыть Telegram →
            </a>
          )}
        </div>
      </div>
    )
  }

  const resolvedPlaceholder =
    ideaPlaceholder ??
    (selectedAgent
      ? `Опишите требования к работе направления «${selectedAgent.toLowerCase()}» в вашей компании...`
      : 'Например: обработка входящих обращений в Telegram и передача квалифицированных сделок в CRM...')

  const computedRows = Math.max(ideaRows, Math.min(8, idea.split('\n').length + 1))
  const effectiveSubmitLabel = IS_REMOTE_LEAD_ENABLED
    ? submitLabel
    : architectureBrief
      ? 'Направить бриф конфигурации в Telegram'
      : 'Направить бриф в Telegram'

  const combinedTags = constructorDraft
    ? [...constructorDraft.channelLabels.slice(0, 3), ...constructorDraft.apiLabels.slice(0, 3)]
    : []
  const extraTagCount = constructorDraft
    ? Math.max(
        0,
        constructorDraft.channelLabels.length + constructorDraft.apiLabels.length - combinedTags.length,
      )
    : 0

  return (
    <form className="process-form" onSubmit={onSubmit} noValidate>
      <input
        type="text"
        name="company_website"
        tabIndex={-1}
        autoComplete="off"
        className="process-honeypot"
        aria-hidden="true"
      />

      {/* State 1: Attached Constructor Architecture Passport */}
      {architectureBrief && (
        <div className="brief-attached-card">
          <div className="brief-attached-head">
            <div className="brief-attached-info">
              <span className="brief-attached-badge">
                <span className="brief-live-dot" aria-hidden="true" />
                Архитектура из конструктора
              </span>
              {!constructorDraft && architectureSummary && (
                <span className="brief-attached-meta">{architectureSummary}</span>
              )}
            </div>
            <div className="brief-attached-actions">
              <Link
                to="/constructor"
                state={{ restoreDraft: true }}
                className="brief-attached-toggle"
              >
                Изменить ↗
              </Link>
              <button
                type="button"
                className="brief-attached-toggle"
                onClick={() => setBriefExpanded((prev) => !prev)}
                aria-expanded={briefExpanded}
              >
                {briefExpanded ? 'Скрыть' : 'Бриф'}
              </button>
              {onClearBrief && (
                <button
                  type="button"
                  className="brief-attached-clear"
                  onClick={onClearBrief}
                  aria-label="Убрать прикреплённый бриф агента"
                >
                  ×
                </button>
              )}
            </div>
          </div>

          {constructorDraft && (
            <>
              <div className="brief-metrics-strip">
                <div className="brief-metric-tile">
                  <span className="brief-metric-k">Запуск</span>
                  <span className="brief-metric-v">{constructorDraft.launchDaysLabel}</span>
                </div>
                <div className="brief-metric-tile">
                  <span className="brief-metric-k">Каналы</span>
                  <span className="brief-metric-v">{constructorDraft.channelsCount}</span>
                </div>
                <div className="brief-metric-tile">
                  <span className="brief-metric-k">Сервисы</span>
                  <span className="brief-metric-v">{constructorDraft.apiConnectorsCount} API</span>
                </div>
                <div className="brief-metric-tile">
                  <span className="brief-metric-k">Контур</span>
                  <span className="brief-metric-v">{constructorDraft.contourLabel}</span>
                </div>
              </div>

              {combinedTags.length > 0 && (
                <div className="brief-tag-row" aria-label="Выбранные каналы и интеграции">
                  {combinedTags.map((tag) => (
                    <span key={tag} className="brief-tag-pill">
                      {tag}
                    </span>
                  ))}
                  {extraTagCount > 0 && <span className="brief-tag-pill">+{extraTagCount}</span>}
                </div>
              )}
            </>
          )}

          {briefExpanded && (
            <pre className="brief-attached-pre" data-lenis-prevent="">
              {architectureBrief}
            </pre>
          )}
        </div>
      )}

      {/* State 2: Saved draft detected from earlier Constructor visit */}
      {!architectureBrief && availableDraft && onAttachAvailableDraft && (
        <div className="brief-bridge-bar">
          <div className="brief-bridge-copy">
            <span className="brief-bridge-eyebrow">Сохранённая сборка из конструктора</span>
            <span className="brief-bridge-text">
              {availableDraft.launchDaysLabel} · {availableDraft.channelsCount} кан. ·{' '}
              {availableDraft.apiConnectorsCount} API · {availableDraft.contourLabel}
            </span>
          </div>
          <button
            type="button"
            className="brief-bridge-btn"
            onClick={onAttachAvailableDraft}
          >
            Прикрепить бриф
          </button>
        </div>
      )}

      {/* State 3: Cold lead bridge to Constructor */}
      {!architectureBrief && !availableDraft && showConstructorBridge && (
        <div className="brief-bridge-bar">
          <div className="brief-bridge-copy">
            <span className="brief-bridge-eyebrow">Детализация технического задания</span>
            <span className="brief-bridge-text">
              Сформируйте каналы, интеграции и правила в конструкторе — спецификация прикрепится к запросу автоматически.
            </span>
          </div>
          <Link to="/constructor" className="brief-bridge-btn">
            Конструктор →
          </Link>
        </div>
      )}

      {!showAgentSelect && !architectureBrief && selectedAgent && (
        <div className="process-selected">
          <span>Направление: {selectedAgent}</span>
          {onClearAgent && (
            <button type="button" onClick={onClearAgent} aria-label="Убрать выбранного агента">
              ×
            </button>
          )}
        </div>
      )}

      {/* Tactile Monochrome Direction Chips (hidden when Constructor architecture is already attached) */}
      {showAgentSelect && !architectureBrief && (
        <div className="process-field" style={{ display: 'grid', gap: '0.45rem' }}>
          <span className="process-field-label">Направление автоматизации</span>
          <div className="form-chip-group" role="radiogroup" aria-label="Направление автоматизации">
            <button
              type="button"
              role="radio"
              aria-checked={agentChoice === ''}
              className={agentChoice === '' ? 'form-chip is-active' : 'form-chip'}
              onClick={() => setAgentChoice('')}
            >
              Комплексно
            </button>
            {CONSTRUCTOR_PRESETS.map((preset) => {
              const active = agentChoice === preset.title
              return (
                <button
                  key={preset.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={active ? 'form-chip is-active' : 'form-chip'}
                  onClick={() => setAgentChoice(preset.title)}
                >
                  {AGENT_CHIP_SHORT[preset.id] ?? preset.title}
                </button>
              )
            })}
          </div>
        </div>
      )}

      <div className="process-row">
        <div className="process-field" style={{ display: 'grid', gap: '0.34rem', alignContent: 'start' }}>
          <label className="process-field" htmlFor={nameId}>
            <span>
              Имя <span aria-hidden="true">*</span>
            </span>
          </label>
          <input
            id={nameId}
            name="name"
            type="text"
            autoComplete="name"
            placeholder="Как к вам обращаться"
            required
            aria-required="true"
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={fieldErrors.name ? nameErrorId : undefined}
            value={name}
            onChange={(event) => {
              setName(event.target.value)
              if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: undefined }))
            }}
          />
          {fieldErrors.name && (
            <span id={nameErrorId} className="process-error" role="alert">
              {fieldErrors.name}
            </span>
          )}
        </div>

        <div className="process-field" style={{ display: 'grid', gap: '0.34rem', alignContent: 'start' }}>
          <label className="process-field" htmlFor={contactId}>
            <span>
              Telegram, телефон или Email <span aria-hidden="true">*</span>
            </span>
          </label>
          <input
            id={contactId}
            name="contact"
            type="text"
            autoComplete="off"
            placeholder="@username или +7 ..."
            required
            aria-required="true"
            aria-invalid={Boolean(fieldErrors.contact)}
            aria-describedby={fieldErrors.contact ? contactErrorId : undefined}
            value={contact}
            onChange={(event) => {
              setContact(event.target.value)
              if (fieldErrors.contact) setFieldErrors((prev) => ({ ...prev, contact: undefined }))
            }}
          />
          {fieldErrors.contact && (
            <span id={contactErrorId} className="process-error" role="alert">
              {fieldErrors.contact}
            </span>
          )}
        </div>
      </div>

      <div className="process-field" style={{ display: 'grid', gap: '0.34rem' }}>
        <label className="process-field" htmlFor={ideaId}>
          {ideaLabel}
        </label>
        <div className="process-idea-box">
          <textarea
            id={ideaId}
            name="idea"
            rows={computedRows}
            value={idea}
            onChange={(event) => setIdea(event.target.value)}
            placeholder={resolvedPlaceholder}
          />
          <div className="process-idea-bar">
            {attachedFile ? (
              <span className="process-file">
                <span className="process-file-name">{attachedFile.name}</span>
                <span className="process-file-size">{formatFileSize(attachedFile.size)}</span>
                <button type="button" onClick={clearFile} aria-label="Удалить файл">
                  ×
                </button>
              </span>
            ) : (
              <button
                type="button"
                className="process-attach-trigger"
                onClick={() => fileRef.current?.click()}
              >
                <svg className="process-clip" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    d="M8.2 12.4 14.6 6a3.1 3.1 0 0 1 4.4 4.4l-8.1 8.1a4.6 4.6 0 0 1-6.5-6.5l7.6-7.6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>Прикрепить регламент или ТЗ</span>
                <span className="process-attach-hint">PDF, DOCX, XLSX · до 10 МБ</span>
              </button>
            )}
          </div>
        </div>
        <input
          ref={fileRef}
          id={fileId}
          type="file"
          name="document"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={onFileChange}
          accept=".pdf,.doc,.docx,.txt,.md,.xlsx,.csv"
        />
      </div>

      <div style={{ display: 'grid', gap: '0.25rem' }}>
        <label className="process-consent" htmlFor={consentId}>
          <input
            id={consentId}
            type="checkbox"
            checked={consent}
            required
            aria-required="true"
            aria-invalid={Boolean(fieldErrors.consent)}
            aria-describedby={fieldErrors.consent ? consentErrorId : undefined}
            onChange={(event) => {
              setConsent(event.target.checked)
              if (fieldErrors.consent) setFieldErrors((prev) => ({ ...prev, consent: undefined }))
            }}
          />
          <span>
            Даю <Link to="/consent">согласие на обработку персональных данных</Link> и подтверждаю ознакомление с{' '}
            <Link to="/privacy">Политикой обработки персональных данных</Link> <span aria-hidden="true">*</span>
          </span>
        </label>
        {fieldErrors.consent && (
          <p id={consentErrorId} className="process-error" role="alert">
            {fieldErrors.consent}
          </p>
        )}
      </div>

      {formError && (
        <p className="process-error" role="alert">
          {formError}
        </p>
      )}

      <div className="process-actions process-actions--stack">
        <button className="process-submit process-submit--full" type="submit" disabled={submitting}>
          {submitting ? 'Отправляем...' : effectiveSubmitLabel}
          {!submitting && (
            <span className="btn-arrow" aria-hidden="true">
              →
            </span>
          )}
        </button>

        <div className="process-trust-foot">
          <span>NDA до передачи материалов</span>
          <span aria-hidden="true">·</span>
          <span>Ответ архитектора до 2 часов</span>
          {!IS_REMOTE_LEAD_ENABLED && (
            <>
              <span aria-hidden="true">·</span>
              <span>Откроется окно Telegram с текстом запроса</span>
            </>
          )}
        </div>
      </div>
    </form>
  )
}
