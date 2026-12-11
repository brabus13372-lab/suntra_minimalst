import { Fragment, useEffect, useMemo, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type {
  ApprovalResolution,
  DialogStatus,
  FeedbackIssueType,
  PortalCase,
  PortalDialog,
  PortalFeedbackItem,
  PortalMessage,
} from '../../types/portal'

export type DialogsTabProps = {
  dialogs: PortalDialog[]
  cases: PortalCase[]
  feedbackItems: PortalFeedbackItem[]
  caseFilter: string
  onCaseFilterChange: (caseCode: string) => void
  onResolveApproval: (
    dialogId: string,
    messageId: string,
    resolution: ApprovalResolution,
  ) => Promise<void>
  onSubmitFeedback: (payload: {
    dialogId: string
    messageId: string
    issueType: FeedbackIssueType
    comment: string
  }) => Promise<void>
}

type StatusFilter = 'all' | DialogStatus

const STATUS_LABELS: Record<DialogStatus, string> = {
  resolved: 'Решён',
  escalated: 'Эскалация',
  awaiting_approval: 'Ждёт одобрения',
}

const STATUS_BADGE_CLASSES: Record<DialogStatus, string> = {
  resolved: 'cab-badge--ok',
  escalated: 'cab-badge--dark',
  awaiting_approval: 'cab-badge--warn',
}

const ISSUE_TYPE_OPTIONS: { value: FeedbackIssueType; label: string }[] = [
  { value: 'wrong_fact', label: 'Ошибка в фактах' },
  { value: 'wrong_tone', label: 'Неверный тон' },
  { value: 'missed_case', label: 'Не сработал кейс' },
  { value: 'should_escalate', label: 'Нужна эскалация' },
  { value: 'other', label: 'Другое' },
]

const ISSUE_TYPE_LABELS: Record<FeedbackIssueType, string> = {
  wrong_fact: 'Ошибка в фактах',
  wrong_tone: 'Неверный тон',
  missed_case: 'Не сработал кейс',
  should_escalate: 'Нужна эскалация',
  other: 'Другое',
}

const ROLE_MODIFIERS: Record<PortalMessage['role'], string> = {
  client: 'cab-msg--client',
  agent: 'cab-msg--agent',
  operator: 'cab-msg--operator',
  system: 'cab-msg--system',
}

function renderHighlightedPii(text: string): ReactNode {
  const parts = text.split(/(\[[A-Z_]+_\d+\])/g)
  return parts.map((part, idx) => {
    if (/^\[[A-Z_]+_\d+\]$/.test(part)) {
      return (
        <span key={idx} className="cab-pii-token">
          {part}
        </span>
      )
    }
    return <Fragment key={idx}>{part}</Fragment>
  })
}

function findPrecedingClientMessage(
  messages: PortalMessage[],
  agentMsgIndex: number,
): PortalMessage | undefined {
  for (let i = agentMsgIndex - 1; i >= 0; i -= 1) {
    if (messages[i].role === 'client') {
      return messages[i]
    }
  }
  return undefined
}

export function DialogsTab({
  dialogs,
  cases,
  feedbackItems,
  caseFilter,
  onCaseFilterChange,
  onResolveApproval,
  onSubmitFeedback,
}: DialogsTabProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedDialogId, setSelectedDialogId] = useState<string>(
    dialogs[0]?.id ?? '',
  )
  const [expandedXRayId, setExpandedXRayId] = useState<string | null>(null)
  const [showLlmTextByMsgId, setShowLlmTextByMsgId] = useState<
    Record<string, boolean>
  >({})
  const [openFeedbackMsgId, setOpenFeedbackMsgId] = useState<string | null>(null)
  const [feedbackIssueType, setFeedbackIssueType] =
    useState<FeedbackIssueType>('wrong_fact')
  const [feedbackComment, setFeedbackComment] = useState('')
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false)
  const [busyApprovalByMsgId, setBusyApprovalByMsgId] = useState<
    Record<string, boolean>
  >({})

  const awaitingCount = useMemo(
    () => dialogs.filter((d) => d.status === 'awaiting_approval').length,
    [dialogs],
  )

  const filteredDialogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return dialogs.filter((d) => {
      if (statusFilter !== 'all' && d.status !== statusFilter) {
        return false
      }
      if (caseFilter !== 'all' && d.primaryCaseCode !== caseFilter) {
        return false
      }
      if (q) {
        const matchesContact = d.contactName.toLowerCase().includes(q)
        const matchesPreview = d.preview.toLowerCase().includes(q)
        const matchesMessages = d.messages.some((m) =>
          m.content.toLowerCase().includes(q),
        )
        if (!matchesContact && !matchesPreview && !matchesMessages) {
          return false
        }
      }
      return true
    })
  }, [dialogs, statusFilter, caseFilter, searchQuery])

  useEffect(() => {
    if (filteredDialogs.length === 0) {
      if (selectedDialogId !== '') {
        setSelectedDialogId('')
      }
      return
    }
    const stillVisible = filteredDialogs.some((d) => d.id === selectedDialogId)
    if (!stillVisible) {
      setSelectedDialogId(filteredDialogs[0].id)
    }
  }, [filteredDialogs, selectedDialogId])

  const selectedDialog = useMemo(
    () => filteredDialogs.find((d) => d.id === selectedDialogId) ?? null,
    [filteredDialogs, selectedDialogId],
  )

  const handleSelectDialog = (dialogId: string) => {
    setSelectedDialogId(dialogId)
    setExpandedXRayId(null)
    setOpenFeedbackMsgId(null)
    setFeedbackComment('')
    setFeedbackIssueType('wrong_fact')
  }

  const handleToggleXRay = (messageId: string) => {
    setExpandedXRayId((prev) => (prev === messageId ? null : messageId))
  }

  const handleToggleLlmText = (messageId: string) => {
    setShowLlmTextByMsgId((prev) => ({
      ...prev,
      [messageId]: !prev[messageId],
    }))
  }

  const handleToggleFeedback = (messageId: string) => {
    setOpenFeedbackMsgId((prev) => {
      if (prev === messageId) {
        return null
      }
      setFeedbackIssueType('wrong_fact')
      setFeedbackComment('')
      return messageId
    })
  }

  const handleApprovalClick = async (
    dialogId: string,
    messageId: string,
    resolution: ApprovalResolution,
  ) => {
    if (busyApprovalByMsgId[messageId]) {
      return
    }
    setBusyApprovalByMsgId((prev) => ({ ...prev, [messageId]: true }))
    try {
      await onResolveApproval(dialogId, messageId, resolution)
    } finally {
      setBusyApprovalByMsgId((prev) => ({ ...prev, [messageId]: false }))
    }
  }

  const handleFeedbackSubmit = async (
    e: FormEvent<HTMLFormElement>,
    dialogId: string,
    messageId: string,
  ) => {
    e.preventDefault()
    if (feedbackSubmitting) {
      return
    }
    setFeedbackSubmitting(true)
    try {
      await onSubmitFeedback({
        dialogId,
        messageId,
        issueType: feedbackIssueType,
        comment: feedbackComment.trim(),
      })
      setOpenFeedbackMsgId(null)
      setFeedbackComment('')
      setFeedbackIssueType('wrong_fact')
    } finally {
      setFeedbackSubmitting(false)
    }
  }

  const statusPills: { id: StatusFilter; label: string }[] = [
    { id: 'all', label: 'Все' },
    { id: 'resolved', label: 'Решён' },
    { id: 'escalated', label: 'Эскалация' },
    {
      id: 'awaiting_approval',
      label:
        awaitingCount > 0
          ? `Ждёт одобрения (${awaitingCount})`
          : 'Ждёт одобрения',
    },
  ]

  return (
    <section className="cab-dialogs-section" aria-label="Диалоги и разбор">
      <div className="cab-dialogs-bar">
        <div className="cab-filter-pills" role="group" aria-label="Фильтр статуса">
          {statusPills.map((pill) => (
            <button
              key={pill.id}
              type="button"
              className={`cab-pill${statusFilter === pill.id ? ' cab-pill--active' : ''}`}
              onClick={() => setStatusFilter(pill.id)}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <div className="cab-dialogs-controls">
          <select
            className="cab-select"
            value={caseFilter}
            onChange={(e) => onCaseFilterChange(e.target.value)}
            aria-label="Фильтр по кейсу"
          >
            <option value="all">Все кейсы</option>
            {cases.map((c) => (
              <option key={c.id} value={c.code}>
                {c.code} · {c.title}
              </option>
            ))}
          </select>

          {caseFilter !== 'all' && (
            <button
              type="button"
              className="cab-active-filter-chip"
              onClick={() => onCaseFilterChange('all')}
            >
              Кейс: {caseFilter} ×
            </button>
          )}

          <input
            type="search"
            className="cab-search"
            placeholder="Поиск по контакту или тексту..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Поиск по диалогам"
          />
        </div>
      </div>

      <div className="cab-split">
        <div className="cab-dialog-list" data-lenis-prevent>
          {filteredDialogs.length === 0 ? (
            <div className="cab-dialog-empty">Диалоги не найдены</div>
          ) : (
            filteredDialogs.map((d) => {
              const isActive = d.id === selectedDialog?.id
              return (
                <button
                  key={d.id}
                  type="button"
                  className={`cab-dialog-item${isActive ? ' cab-dialog-item--active' : ''}`}
                  onClick={() => handleSelectDialog(d.id)}
                >
                  <div className="cab-dialog-item-top">
                    <span className="cab-dialog-contact">{d.contactName}</span>
                    <span className="cab-dialog-time mono">{d.updatedAt}</span>
                  </div>
                  <div className="cab-dialog-preview">{d.preview}</div>
                  <div className="cab-dialog-item-meta">
                    <span className="cab-badge cab-badge--muted mono">
                      {d.channel}
                    </span>
                    <span className="cab-badge cab-badge--muted mono">
                      {d.primaryCaseCode}
                    </span>
                    <span className={`cab-badge ${STATUS_BADGE_CLASSES[d.status]}`}>
                      {STATUS_LABELS[d.status]}
                    </span>
                  </div>
                </button>
              )
            })
          )}
        </div>

        <div className="cab-thread">
          {!selectedDialog ? (
            <div className="cab-thread-empty">
              Нет диалогов по выбранному фильтру
            </div>
          ) : (
            <>
              <div className="cab-thread-head">
                <div className="cab-thread-head-top">
                  <div>
                    <div className="cab-thread-contact">
                      {selectedDialog.contactName}
                    </div>
                    <div className="cab-thread-meta">
                      {selectedDialog.contactMeta} · {selectedDialog.channel}
                    </div>
                  </div>
                  <div className="cab-thread-badges">
                    <span className="cab-badge cab-badge--muted mono">
                      {selectedDialog.primaryCaseCode} ·{' '}
                      {selectedDialog.primaryCaseTitle}
                    </span>
                    <span
                      className={`cab-badge ${STATUS_BADGE_CLASSES[selectedDialog.status]}`}
                    >
                      {STATUS_LABELS[selectedDialog.status]}
                    </span>
                  </div>
                </div>
                {selectedDialog.summary && (
                  <div className="cab-thread-summary">
                    Сводка: {selectedDialog.summary}
                  </div>
                )}
              </div>

              <div className="cab-messages" data-lenis-prevent>
                {selectedDialog.messages.map((msg, msgIndex) => {
                  const isBusy = Boolean(busyApprovalByMsgId[msg.id])
                  const isXRayOpen = expandedXRayId === msg.id
                  const isLlmOpen = Boolean(showLlmTextByMsgId[msg.id])
                  const isFeedbackOpen = openFeedbackMsgId === msg.id
                  const msgFeedbacks = feedbackItems.filter(
                    (f) =>
                      f.messageId === msg.id && f.dialogId === selectedDialog.id,
                  )
                  const precedingClientMsg = findPrecedingClientMessage(
                    selectedDialog.messages,
                    msgIndex,
                  )
                  const llmInputText =
                    precedingClientMsg?.redactedContent ??
                    precedingClientMsg?.content ??
                    msg.redactedContent ??
                    msg.content

                  return (
                    <div
                      key={msg.id}
                      className={`cab-msg ${ROLE_MODIFIERS[msg.role]}`}
                    >
                      <div className="cab-msg-head">
                        <span className="cab-msg-author">{msg.author}</span>
                        <span className="cab-msg-time mono">
                          {msg.timestamp}
                        </span>
                      </div>

                      <div className="cab-msg-body">{msg.content}</div>

                      {msg.approvalState === 'pending' && (
                        <div className="cab-hitl-bar">
                          <span className="cab-hitl-label">
                            Требуется подтверждение менеджера (HITL)
                          </span>
                          <div className="cab-hitl-actions">
                            <button
                              type="button"
                              className="cab-btn-primary cab-btn-sm"
                              disabled={isBusy}
                              onClick={() =>
                                void handleApprovalClick(
                                  selectedDialog.id,
                                  msg.id,
                                  'approved',
                                )
                              }
                            >
                              Одобрить и отправить
                            </button>
                            <button
                              type="button"
                              className="cab-btn-ghost cab-btn-sm"
                              disabled={isBusy}
                              onClick={() =>
                                void handleApprovalClick(
                                  selectedDialog.id,
                                  msg.id,
                                  'taken_over',
                                )
                              }
                            >
                              Перехватить
                            </button>
                          </div>
                        </div>
                      )}

                      {msg.approvalState === 'approved' && (
                        <div className="cab-hitl-resolved mono">
                          ✓ Одобрено и отправлено клиенту
                        </div>
                      )}

                      {msg.approvalState === 'taken_over' && (
                        <div className="cab-hitl-resolved mono">
                          → Диалог перехвачен оператором
                        </div>
                      )}

                      {msg.role === 'agent' && msg.trace && (
                        <>
                          <div className="cab-msg-footer">
                            <span className="cab-trace-line mono">
                              {msg.trace.caseCode} · {msg.trace.latencySec}s ·{' '}
                              {msg.trace.piiMaskedCount > 0
                                ? `PII скрыто (${msg.trace.piiMaskedCount})`
                                : 'PII не обнаружено'}
                            </span>
                            <button
                              type="button"
                              className="cab-trace-toggle"
                              onClick={() => handleToggleXRay(msg.id)}
                            >
                              {isXRayOpen ? 'Скрыть разбор' : 'Подробнее'}
                            </button>
                            <button
                              type="button"
                              className="cab-feedback-trigger"
                              onClick={() => handleToggleFeedback(msg.id)}
                            >
                              Отметить ошибку
                            </button>
                          </div>

                          {isXRayOpen && (
                            <div className="cab-xray">
                              <div className="cab-xray-head">
                                <span>
                                  {msg.trace.caseCode} · {msg.trace.caseTitle}{' '}
                                  — {msg.trace.appliedRule}
                                </span>
                                <span className="mono">
                                  {msg.trace.modelTierLabel}
                                </span>
                              </div>

                              <div className="cab-xray-grid">
                                <div className="cab-xray-block">
                                  <div className="cab-xray-label">
                                    Источники и инструменты
                                  </div>
                                  <ul className="cab-xray-list">
                                    {msg.trace.ragSources.length === 0 &&
                                    msg.trace.toolCalls.length === 0 ? (
                                      <li>Только регламент сборки</li>
                                    ) : (
                                      <>
                                        {msg.trace.ragSources.map((src, idx) => (
                                          <li key={`rag-${idx}`}>{src}</li>
                                        ))}
                                        {msg.trace.toolCalls.map((t, idx) => (
                                          <li
                                            key={`tool-${idx}`}
                                            className="mono"
                                          >
                                            {`${t.system}: ${t.action} [${t.accessMode}] → ${t.result}`}
                                          </li>
                                        ))}
                                      </>
                                    )}
                                  </ul>
                                </div>

                                <div className="cab-xray-block">
                                  <div className="cab-xray-label">
                                    Проверки ограничений (Guardrails)
                                  </div>
                                  {msg.trace.guardrails.map((g, idx) => (
                                    <div key={idx} className="cab-guardrail-row">
                                      <span
                                        className={`cab-badge ${
                                          g.status === 'ok'
                                            ? 'cab-badge--ok'
                                            : 'cab-badge--warn'
                                        }`}
                                      >
                                        {g.status === 'ok' ? 'OK' : 'Блок'}
                                      </span>
                                      <span className="cab-guardrail-rule">
                                        {g.rule}
                                      </span>
                                      <span className="cab-guardrail-detail">
                                        {g.detail}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>

                              <button
                                type="button"
                                className="cab-xray-llm-toggle"
                                onClick={() => handleToggleLlmText(msg.id)}
                              >
                                {isLlmOpen
                                  ? 'Скрыть текст LLM'
                                  : 'Показать текст, ушедший в LLM'}
                              </button>

                              {isLlmOpen && (
                                <div className="cab-xray-llm-box">
                                  <div className="cab-xray-llm-entry">
                                    <div className="cab-xray-label">
                                      Вход в LLM (после PII-щита):
                                    </div>
                                    <div className="cab-xray-llm-text mono">
                                      {renderHighlightedPii(llmInputText)}
                                    </div>
                                  </div>
                                  {msg.redactedContent && (
                                    <div className="cab-xray-llm-entry">
                                      <div className="cab-xray-label">
                                        Ответ модели (до обратной подстановки):
                                      </div>
                                      <div className="cab-xray-llm-text mono">
                                        {renderHighlightedPii(
                                          msg.redactedContent,
                                        )}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          )}

                          {isFeedbackOpen && (
                            <form
                              className="cab-feedback-form"
                              onSubmit={(e) =>
                                void handleFeedbackSubmit(
                                  e,
                                  selectedDialog.id,
                                  msg.id,
                                )
                              }
                            >
                              <select
                                className="cab-select"
                                value={feedbackIssueType}
                                onChange={(e) =>
                                  setFeedbackIssueType(
                                    e.target.value as FeedbackIssueType,
                                  )
                                }
                                aria-label="Тип замечания"
                              >
                                {ISSUE_TYPE_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="text"
                                className="cab-input"
                                placeholder="Короткий комментарий..."
                                value={feedbackComment}
                                onChange={(e) =>
                                  setFeedbackComment(e.target.value)
                                }
                                aria-label="Комментарий к ошибке"
                              />
                              <div className="cab-feedback-row">
                                <button
                                  type="submit"
                                  className="cab-btn-primary cab-btn-sm"
                                  disabled={feedbackSubmitting}
                                >
                                  Сохранить
                                </button>
                                <button
                                  type="button"
                                  className="cab-btn-ghost cab-btn-sm"
                                  disabled={feedbackSubmitting}
                                  onClick={() => setOpenFeedbackMsgId(null)}
                                >
                                  Отмена
                                </button>
                              </div>
                            </form>
                          )}

                          {msgFeedbacks.length > 0 && (
                            <div className="cab-feedback-saved">
                              {msgFeedbacks.map((fb) => (
                                <div key={fb.id} className="cab-feedback-item">
                                  <span className="cab-badge cab-badge--muted">
                                    {ISSUE_TYPE_LABELS[fb.issueType]}
                                  </span>
                                  {fb.comment && (
                                    <span className="cab-feedback-comment">
                                      {fb.comment}
                                    </span>
                                  )}
                                  <span className="cab-feedback-time mono">
                                    {fb.createdAt}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  )
}
