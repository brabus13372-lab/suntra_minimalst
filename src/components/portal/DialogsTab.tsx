import { useEffect, useMemo, useState, type FormEvent } from 'react'
import type {
  ApprovalResolution,
  DialogStatus,
  FeedbackIssueType,
  PortalDialog,
  PortalFeedbackItem,
  PortalMessage,
} from '../../types/portal'

export type DialogsTabProps = {
  dialogs: PortalDialog[]
  feedbackItems: PortalFeedbackItem[]
  canControl: boolean
  focusedDialogId: string | null
  onClearFocusedDialog: () => void
  onResolveApproval: (
    dialogId: string,
    messageId: string,
    resolution: ApprovalResolution,
  ) => Promise<void>
  onResumeAi: (dialogId: string) => Promise<void>
  onSubmitFeedback: (payload: {
    dialogId: string
    messageId: string
    issueType: FeedbackIssueType
    comment: string
  }) => Promise<void>
}

type StatusFilter = 'all' | DialogStatus

const STATUS_LABELS: Record<DialogStatus, string> = {
  resolved: 'Решено ИИ',
  escalated: 'У менеджера',
  awaiting_approval: 'Ждёт решения',
}

const STATUS_BADGE_CLASSES: Record<DialogStatus, string> = {
  resolved: 'cab-badge--muted',
  escalated: 'cab-badge--outline',
  awaiting_approval: 'cab-badge--dark',
}

const ISSUE_TYPE_OPTIONS: { value: FeedbackIssueType; label: string }[] = [
  { value: 'wrong_fact', label: 'Ошибка в фактах' },
  { value: 'wrong_tone', label: 'Неподходящий тон' },
  { value: 'missed_case', label: 'Не учтено правило' },
  { value: 'should_escalate', label: 'Нужно было передать менеджеру' },
  { value: 'other', label: 'Другое' },
]

const ISSUE_TYPE_LABELS: Record<FeedbackIssueType, string> = {
  wrong_fact: 'Ошибка в фактах',
  wrong_tone: 'Неподходящий тон',
  missed_case: 'Не учтено правило',
  should_escalate: 'Нужно было передать менеджеру',
  other: 'Другое',
}

const ROLE_MODIFIERS: Record<PortalMessage['role'], string> = {
  client: 'cab-msg--client',
  agent: 'cab-msg--agent',
  operator: 'cab-msg--operator',
  system: 'cab-msg--system',
}

export function DialogsTab({
  dialogs,
  feedbackItems,
  canControl,
  focusedDialogId,
  onClearFocusedDialog,
  onResolveApproval,
  onResumeAi,
  onSubmitFeedback,
}: DialogsTabProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedDialogId, setSelectedDialogId] = useState<string>(
    dialogs[0]?.id ?? '',
  )
  const [expandedBasisId, setExpandedBasisId] = useState<string | null>(null)
  const [openFeedbackMsgId, setOpenFeedbackMsgId] = useState<string | null>(null)
  const [feedbackIssueType, setFeedbackIssueType] =
    useState<FeedbackIssueType>('wrong_fact')
  const [feedbackComment, setFeedbackComment] = useState('')
  const [feedbackError, setFeedbackError] = useState<string | null>(null)
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false)
  const [busyApprovalByMsgId, setBusyApprovalByMsgId] = useState<
    Record<string, boolean>
  >({})
  const [busyResumeByDialogId, setBusyResumeByDialogId] = useState<
    Record<string, boolean>
  >({})

  useEffect(() => {
    if (!focusedDialogId) return
    const exists = dialogs.some((d) => d.id === focusedDialogId)
    if (exists) {
      setStatusFilter('all')
      setSearchQuery('')
      setSelectedDialogId(focusedDialogId)
      setExpandedBasisId(null)
      setOpenFeedbackMsgId(null)
      setFeedbackComment('')
      setFeedbackError(null)
    }
    onClearFocusedDialog()
  }, [dialogs, focusedDialogId, onClearFocusedDialog])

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
      if (q) {
        const matchesContact = d.contactName.toLowerCase().includes(q)
        const matchesMeta = d.contactMeta.toLowerCase().includes(q)
        const matchesPreview = d.preview.toLowerCase().includes(q)
        const matchesMessages = d.messages.some((m) =>
          m.content.toLowerCase().includes(q),
        )
        if (
          !matchesContact &&
          !matchesMeta &&
          !matchesPreview &&
          !matchesMessages
        ) {
          return false
        }
      }
      return true
    })
  }, [dialogs, statusFilter, searchQuery])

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
    setExpandedBasisId(null)
    setOpenFeedbackMsgId(null)
    setFeedbackComment('')
    setFeedbackError(null)
    setFeedbackIssueType('wrong_fact')
  }

  const handleToggleBasis = (messageId: string) => {
    setExpandedBasisId((prev) => (prev === messageId ? null : messageId))
  }

  const handleToggleFeedback = (messageId: string) => {
    setOpenFeedbackMsgId((prev) => {
      if (prev === messageId) {
        setFeedbackError(null)
        return null
      }
      setFeedbackIssueType('wrong_fact')
      setFeedbackComment('')
      setFeedbackError(null)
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

  const handleResumeClick = async (dialogId: string) => {
    if (busyResumeByDialogId[dialogId]) {
      return
    }
    setBusyResumeByDialogId((prev) => ({ ...prev, [dialogId]: true }))
    try {
      await onResumeAi(dialogId)
    } finally {
      setBusyResumeByDialogId((prev) => ({ ...prev, [dialogId]: false }))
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
    const clean = feedbackComment.trim()
    if (!clean) {
      setFeedbackError('Опишите коротко, что пошло не так.')
      return
    }
    setFeedbackSubmitting(true)
    setFeedbackError(null)
    try {
      await onSubmitFeedback({
        dialogId,
        messageId,
        issueType: feedbackIssueType,
        comment: clean,
      })
      setOpenFeedbackMsgId(null)
      setFeedbackComment('')
      setFeedbackIssueType('wrong_fact')
    } catch (err) {
      setFeedbackError(
        err instanceof Error ? err.message : 'Не удалось отправить замечание.',
      )
    } finally {
      setFeedbackSubmitting(false)
    }
  }

  const statusPills: { id: StatusFilter; label: string }[] = [
    { id: 'all', label: 'Все' },
    {
      id: 'awaiting_approval',
      label:
        awaitingCount > 0
          ? `Ждут решения (${awaitingCount})`
          : 'Ждут решения',
    },
    { id: 'escalated', label: 'Передано менеджеру' },
    { id: 'resolved', label: 'Решено ИИ' },
  ]

  return (
    <section className="cab-dialogs-section" aria-label="Диалоги">
      <div className="cab-dialogs-bar">
        <div
          className="cab-filter-pills"
          role="group"
          aria-label="Фильтр по статусу"
        >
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

        <input
          type="search"
          className="cab-search"
          placeholder="Поиск по клиенту или тексту..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          aria-label="Поиск по диалогам"
        />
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
                    <span className="cab-dialog-channel">{d.channel}</span>
                    <span
                      className={`cab-badge ${STATUS_BADGE_CLASSES[d.status]}`}
                    >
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
              Выберите диалог или измените фильтр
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
                      {selectedDialog.contactMeta
                        ? `${selectedDialog.contactMeta} · ${selectedDialog.channel}`
                        : selectedDialog.channel}
                    </div>
                  </div>
                  <div className="cab-thread-actions">
                    <span
                      className={`cab-badge ${STATUS_BADGE_CLASSES[selectedDialog.status]}`}
                    >
                      {STATUS_LABELS[selectedDialog.status]}
                    </span>
                    {selectedDialog.status === 'escalated' && canControl && (
                      <button
                        type="button"
                        className="cab-btn-ghost cab-btn-sm"
                        disabled={Boolean(
                          busyResumeByDialogId[selectedDialog.id],
                        )}
                        onClick={() => void handleResumeClick(selectedDialog.id)}
                      >
                        {busyResumeByDialogId[selectedDialog.id]
                          ? 'Возвращаем...'
                          : 'Вернуть агенту'}
                      </button>
                    )}
                  </div>
                </div>
                {selectedDialog.summary && (
                  <div className="cab-thread-summary">
                    {selectedDialog.summary}
                  </div>
                )}
              </div>

              <div className="cab-messages" data-lenis-prevent>
                {selectedDialog.messages.map((msg) => {
                  const isBusy = Boolean(busyApprovalByMsgId[msg.id])
                  const isBasisOpen = expandedBasisId === msg.id
                  const isFeedbackOpen = openFeedbackMsgId === msg.id
                  const msgFeedbacks = feedbackItems.filter(
                    (f) =>
                      f.messageId === msg.id && f.dialogId === selectedDialog.id,
                  )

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
                        <div className="cab-decision-bar">
                          <span className="cab-decision-label">
                            Агент подготовил ответ и ждёт подтверждения
                          </span>
                          {canControl ? (
                            <div className="cab-decision-actions">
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
                                Перехватить диалог
                              </button>
                            </div>
                          ) : (
                            <span className="cab-decision-readonly">
                              Подтверждение доступно администратору или оператору
                            </span>
                          )}
                        </div>
                      )}

                      {msg.approvalState === 'approved' && (
                        <div className="cab-decision-resolved">
                          ✓ Ответ одобрен и отправлен клиенту
                        </div>
                      )}

                      {msg.approvalState === 'taken_over' && (
                        <div className="cab-decision-resolved">
                          → Диалог перехвачен менеджером
                        </div>
                      )}

                      {msg.role === 'agent' && (
                        <>
                          <div className="cab-msg-footer">
                            {msg.trace && (
                              <button
                                type="button"
                                className="cab-msg-link"
                                onClick={() => handleToggleBasis(msg.id)}
                              >
                                {isBasisOpen
                                  ? 'Скрыть основание'
                                  : 'Основание ответа'}
                              </button>
                            )}
                            <button
                              type="button"
                              className="cab-msg-link"
                              onClick={() => handleToggleFeedback(msg.id)}
                            >
                              {isFeedbackOpen
                                ? 'Отмена'
                                : 'Сообщить об ошибке'}
                            </button>
                          </div>

                          {isBasisOpen && msg.trace && (
                            <div className="cab-basis">
                              <div className="cab-basis-row">
                                <span className="cab-basis-key">Сценарий</span>
                                <span className="cab-basis-val">
                                  {msg.trace.caseTitle} —{' '}
                                  {msg.trace.appliedRule}
                                </span>
                              </div>

                              <div className="cab-basis-row">
                                <span className="cab-basis-key">
                                  Источники и системы
                                </span>
                                <div className="cab-basis-val">
                                  {msg.trace.ragSources.length === 0 &&
                                  msg.trace.toolCalls.length === 0 ? (
                                    <span>Стандартные правила работы агента</span>
                                  ) : (
                                    <ul className="cab-basis-list">
                                      {msg.trace.ragSources.map((src, idx) => (
                                        <li key={`rag-${idx}`}>{src}</li>
                                      ))}
                                      {msg.trace.toolCalls.map((t, idx) => (
                                        <li key={`tool-${idx}`}>
                                          {t.system} — {t.result}
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                              </div>

                              {msg.trace.guardrails.length > 0 && (
                                <div className="cab-basis-row">
                                  <span className="cab-basis-key">
                                    Ограничения
                                  </span>
                                  <div className="cab-basis-val cab-basis-checks">
                                    {msg.trace.guardrails.map((g, idx) => (
                                      <div
                                        key={idx}
                                        className="cab-basis-check"
                                      >
                                        <span
                                          className={`cab-badge ${
                                            g.status === 'ok'
                                              ? 'cab-badge--outline'
                                              : 'cab-badge--dark'
                                          }`}
                                        >
                                          {g.status === 'ok'
                                            ? 'Соблюдено'
                                            : 'Остановлено'}
                                        </span>
                                        <span>
                                          {g.rule}: {g.detail}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              <div className="cab-basis-row">
                                <span className="cab-basis-key">
                                  Персональные данные
                                </span>
                                <span className="cab-basis-val">
                                  {msg.trace.piiMaskedCount > 0
                                    ? `Перед обработкой скрыто персональных данных: ${msg.trace.piiMaskedCount}`
                                    : 'Персональные данные в сообщении не обнаружены'}
                                </span>
                              </div>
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
                                aria-label="Причина замечания"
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
                                onChange={(e) => {
                                  setFeedbackComment(e.target.value)
                                  if (feedbackError) setFeedbackError(null)
                                }}
                                aria-label="Комментарий"
                              />
                              {feedbackError && (
                                <p className="cab-alert" role="alert">
                                  {feedbackError}
                                </p>
                              )}
                              <div className="cab-feedback-row">
                                <button
                                  type="submit"
                                  className="cab-btn-primary cab-btn-sm"
                                  disabled={feedbackSubmitting}
                                >
                                  Отправить
                                </button>
                                <button
                                  type="button"
                                  className="cab-btn-ghost cab-btn-sm"
                                  disabled={feedbackSubmitting}
                                  onClick={() => {
                                    setOpenFeedbackMsgId(null)
                                    setFeedbackError(null)
                                  }}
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
