import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { CONSTRUCTOR_PRESETS } from '../../data/constructor'
import { SITE } from '../../data/site'
import {
  buildLeadMailto,
  buildLeadText,
  formatFileSize,
  MAX_ATTACHMENT_BYTES,
  submitLead,
  type LeadPayload,
} from '../../services/leadSubmit'

export type LeadFormProps = {
  source: string
  submitLabel: string
  selectedAgent?: string | null
  onClearAgent?: () => void
  showAgentSelect?: boolean
  initialNote?: string | null
  architectureBrief?: string
  architectureJson?: string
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

type UnconfiguredFallback = {
  message: string
  payload: LeadPayload
}

export function LeadForm({
  source,
  submitLabel,
  selectedAgent = null,
  onClearAgent,
  showAgentSelect = false,
  initialNote = null,
  architectureBrief,
  architectureJson,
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
  const agentId = `${uid}-agent`
  const ideaId = `${uid}-idea`
  const fileId = `${uid}-file`
  const consentId = `${uid}-consent`
  const consentErrorId = `${uid}-consent-error`

  const [name, setName] = useState('')
  const [contact, setContact] = useState('')
  const [agentChoice, setAgentChoice] = useState('')
  const [idea, setIdea] = useState(initialNote ?? '')
  const [consent, setConsent] = useState(false)
  const [attachedFile, setAttachedFile] = useState<File | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [sentMessage, setSentMessage] = useState<string | null>(null)
  const [unconfiguredFallback, setUnconfiguredFallback] = useState<UnconfiguredFallback | null>(null)
  const [copied, setCopied] = useState(false)

  const fileRef = useRef<HTMLInputElement | null>(null)
  const copyTimerRef = useRef<number | null>(null)

  useEffect(() => {
    if (initialNote) {
      setIdea(initialNote)
    }
  }, [initialNote])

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
    if (!unconfiguredFallback) return
    const text = buildLeadText(unconfiguredFallback.payload)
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
    setSubmitting(true)

    const payload: LeadPayload = {
      name: trimmedName,
      contact: trimmedContact,
      idea: idea.trim(),
      selectedAgent: showAgentSelect ? agentChoice || null : selectedAgent,
      source,
      file: attachedFile,
      architectureBrief,
      architectureJson,
    }

    const result = await submitLead(payload)

    setSubmitting(false)

    if (!result.ok) {
      if (result.code === 'unconfigured') {
        setUnconfiguredFallback({ message: result.error, payload })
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

  if (unconfiguredFallback) {
    const mailtoHref = buildLeadMailto(SITE.contacts.email, unconfiguredFallback.payload)
    return (
      <div className="process-done-box" role="status">
        <p className="process-done">{unconfiguredFallback.message}</p>
        <p className="process-done-meta">
          Мы уже подготовили текст вашего брифа — выберите удобный способ отправки
          {unconfiguredFallback.payload.file
            ? ` (документ «${unconfiguredFallback.payload.file.name}» приложите вручную).`
            : '.'}
        </p>
        <div className="process-done-actions">
          <a
            href={SITE.contacts.telegramUrl}
            target="_blank"
            rel="noreferrer"
            className="process-reset"
          >
            Открыть Telegram →
          </a>
          <a href={mailtoHref} className="process-reset">
            Отправить по Email
          </a>
          <button type="button" className="process-reset" onClick={onCopyBrief}>
            {copied ? 'Скопировано ✓' : 'Скопировать текст заявки'}
          </button>
          <button
            type="button"
            className="process-reset"
            onClick={() => {
              setUnconfiguredFallback(null)
              setCopied(false)
              setFormError('')
            }}
          >
            Вернуться к редактированию формы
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
          Нужен срочный ответ? Напишите нам напрямую в Telegram ({SITE.contacts.telegramHandle}).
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
      ? `Расскажите, как должен работать «${selectedAgent.toLowerCase()}» в вашей компании...`
      : 'Например: нужно отвечать клиентам в Telegram и передавать заявки в CRM...')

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

      {!showAgentSelect && selectedAgent && (
        <div className="process-selected">
          <span>Направление: {selectedAgent}</span>
          {onClearAgent && (
            <button type="button" onClick={onClearAgent} aria-label="Убрать выбранного агента">
              ×
            </button>
          )}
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
              Почта, телефон или Telegram <span aria-hidden="true">*</span>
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

      {showAgentSelect && (
        <div className="process-field" style={{ display: 'grid', gap: '0.34rem' }}>
          <label className="process-field" htmlFor={agentId}>
            Направление автоматизации
          </label>
          <select
            id={agentId}
            value={agentChoice}
            onChange={(event) => setAgentChoice(event.target.value)}
          >
            <option value="">Комплексная задача / пока не определено</option>
            {CONSTRUCTOR_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.title}>
                {preset.index} · {preset.title}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="process-field" style={{ display: 'grid', gap: '0.34rem' }}>
        <label className="process-field" htmlFor={ideaId}>
          {ideaLabel}
        </label>
        <div className="process-idea">
          <textarea
            id={ideaId}
            name="idea"
            rows={ideaRows}
            value={idea}
            onChange={(event) => setIdea(event.target.value)}
            placeholder={resolvedPlaceholder}
          />
          <button
            type="button"
            className="process-clip-btn"
            onClick={() => fileRef.current?.click()}
            title="Прикрепить документ (до 10 МБ)"
            aria-label="Прикрепить документ (до 10 МБ)"
          >
            <svg className="process-clip" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M8.2 12.4 14.6 6a3.1 3.1 0 0 1 4.4 4.4l-8.1 8.1a4.6 4.6 0 0 1-6.5-6.5l7.6-7.6"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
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
        {attachedFile && (
          <span className="process-file">
            <span className="process-file-name">{attachedFile.name}</span>
            <span className="process-file-size">{formatFileSize(attachedFile.size)}</span>
            <button type="button" onClick={clearFile} aria-label="Удалить файл">
              ×
            </button>
          </span>
        )}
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
            Согласен на обработку данных согласно{' '}
            <Link to="/privacy">политике конфиденциальности</Link>{' '}
            <span aria-hidden="true">*</span>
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

      <div className="process-actions">
        <button className="process-submit" type="submit" disabled={submitting}>
          {submitting ? 'Отправляем...' : submitLabel}
          {!submitting && (
            <span className="btn-arrow" aria-hidden="true">
              →
            </span>
          )}
        </button>
        {showTelegramAlt ? (
          <div className="process-alt">
            <span className="process-note">Ответим в течение 2 часов</span>
            <a
              href={SITE.contacts.telegramUrl}
              target="_blank"
              rel="noreferrer"
              className="process-tg-link"
            >
              или написать в Telegram ({SITE.contacts.telegramHandle})
            </a>
          </div>
        ) : (
          <span className="process-note">Ответим в течение 2 часов</span>
        )}
      </div>
    </form>
  )
}
