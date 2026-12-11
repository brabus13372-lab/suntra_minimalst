import { useEffect, useRef, useState, type FormEvent } from 'react'
import type {
  CaseCategory,
  PortalCase,
  PortalProfileId,
  SandboxTestResult,
} from '../../types/portal'

export type CasesTabProps = {
  profileId: PortalProfileId
  cases: PortalCase[]
  dialogCountByCase: Record<string, number>
  onOpenCaseDialogs: (caseCode: string) => void
  onRunSandbox: (input: string) => Promise<SandboxTestResult>
}

type CategoryFilter = 'all' | CaseCategory

const CATEGORY_FILTERS: { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'standard', label: 'Стандарт' },
  { id: 'guardrail', label: 'Ограничения' },
  { id: 'escalation', label: 'Эскалация' },
]

const CATEGORY_META: Record<CaseCategory, { label: string; badgeClass: string }> = {
  standard: { label: 'Стандарт', badgeClass: 'cab-badge cab-badge--muted' },
  guardrail: { label: 'Ограничения', badgeClass: 'cab-badge cab-badge--warn' },
  escalation: { label: 'Эскалация', badgeClass: 'cab-badge cab-badge--dark' },
}

const PII_TOKEN_SPLIT_RE = /(\[(?:PERSON|PHONE|EMAIL|INN|PASSPORT)_\d+\])/g
const PII_TOKEN_EXACT_RE = /^\[(?:PERSON|PHONE|EMAIL|INN|PASSPORT)_\d+\]$/

function renderRedactedText(text: string) {
  return text.split(PII_TOKEN_SPLIT_RE).map((part, index) =>
    PII_TOKEN_EXACT_RE.test(part) ? (
      <span key={`${part}-${index}`} className="cab-pii-token">
        {part}
      </span>
    ) : (
      part
    ),
  )
}

export function CasesTab({
  profileId,
  cases,
  dialogCountByCase,
  onOpenCaseDialogs,
  onRunSandbox,
}: CasesTabProps) {
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all')
  const [sandboxOpen, setSandboxOpen] = useState(true)
  const [sandboxInput, setSandboxInput] = useState('')
  const [sandboxResult, setSandboxResult] = useState<SandboxTestResult | null>(null)
  const [isRunning, setIsRunning] = useState(false)
  const [sandboxError, setSandboxError] = useState<string | null>(null)
  const requestSeqRef = useRef(0)

  useEffect(() => {
    requestSeqRef.current += 1
    setCategoryFilter('all')
    setSandboxInput('')
    setSandboxResult(null)
    setSandboxError(null)
    setIsRunning(false)
  }, [profileId])

  const filteredCases =
    categoryFilter === 'all'
      ? cases
      : cases.filter((item) => item.category === categoryFilter)

  const samplePrompts = cases.flatMap((item) => item.samplePrompts).slice(0, 4)

  async function executeSandbox(rawInput: string) {
    const trimmed = rawInput.trim()
    if (!trimmed) return

    const requestId = ++requestSeqRef.current
    setIsRunning(true)
    setSandboxError(null)

    try {
      const result = await onRunSandbox(trimmed)
      if (requestSeqRef.current === requestId) {
        setSandboxResult(result)
      }
    } catch {
      if (requestSeqRef.current === requestId) {
        setSandboxError('Не удалось выполнить проверку кейса.')
      }
    } finally {
      if (requestSeqRef.current === requestId) {
        setIsRunning(false)
      }
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void executeSandbox(sandboxInput)
  }

  function handleChipClick(prompt: string) {
    setSandboxInput(prompt)
    void executeSandbox(prompt)
  }

  return (
    <div className="cab-cases-tab">
      <div className="cab-cases-top">
        <div className="cab-filter-pills" role="group" aria-label="Фильтр кейсов">
          {CATEGORY_FILTERS.map((filter) => {
            const active = categoryFilter === filter.id
            return (
              <button
                key={filter.id}
                type="button"
                className={active ? 'cab-pill cab-pill--active' : 'cab-pill'}
                aria-pressed={active}
                onClick={() => setCategoryFilter(filter.id)}
              >
                {filter.label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="cab-cases-list">
        {filteredCases.map((c) => {
          const categoryMeta = CATEGORY_META[c.category]
          const dialogCount = dialogCountByCase[c.code] ?? 0
          return (
            <article key={c.id} className="cab-case-card">
              <div className="cab-case-head">
                <span className="cab-case-code mono">{c.code}</span>
                <span className={categoryMeta.badgeClass}>{categoryMeta.label}</span>
                <h3 className="cab-case-title">{c.title}</h3>
              </div>

              <div className="cab-case-grid">
                <div className="cab-case-col">
                  <div className="cab-case-col-label">Триггер</div>
                  <p>{c.trigger}</p>
                </div>
                <div className="cab-case-col">
                  <div className="cab-case-col-label">Алгоритм ответа</div>
                  <p>{c.responseAlgorithm}</p>
                </div>
                <div className="cab-case-col">
                  <div className="cab-case-col-label">Эскалация</div>
                  <p>{c.escalationRule}</p>
                </div>
              </div>

              <div className="cab-case-footer">
                <span className="cab-case-hits mono">Срабатываний: {c.hitCount}</span>
                <button
                  type="button"
                  className="cab-case-dialogs-btn"
                  onClick={() => onOpenCaseDialogs(c.code)}
                >
                  Диалоги ({dialogCount}) →
                </button>
              </div>
            </article>
          )
        })}
      </div>

      <section className="cab-sandbox" aria-label="Проверка кейса">
        <div className="cab-sandbox-head">
          <h3 className="cab-section-title">Проверка кейса (мини-песочница)</h3>
          <button
            type="button"
            className="cab-sandbox-toggle"
            aria-expanded={sandboxOpen}
            onClick={() => setSandboxOpen((prev) => !prev)}
          >
            {sandboxOpen ? 'Свернуть' : 'Развернуть'}
          </button>
        </div>

        {sandboxOpen && (
          <div className="cab-sandbox-body">
            {samplePrompts.length > 0 && (
              <div className="cab-sandbox-chips">
                {samplePrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    className="cab-sandbox-chip"
                    disabled={isRunning}
                    onClick={() => handleChipClick(prompt)}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            <form className="cab-sandbox-form" onSubmit={handleSubmit}>
              <input
                type="text"
                className="cab-sandbox-input"
                value={sandboxInput}
                onChange={(e) => setSandboxInput(e.target.value)}
                placeholder="Введите тестовый запрос клиента (можно с ФИО, телефоном, ИНН)..."
                aria-label="Тестовый запрос клиента"
                disabled={isRunning}
              />
              <button
                type="submit"
                className="cab-btn-primary cab-btn-sm"
                disabled={isRunning || sandboxInput.trim().length === 0}
              >
                {isRunning ? 'Проверка...' : 'Проверить →'}
              </button>
            </form>

            {sandboxError && <p className="cab-sandbox-error">{sandboxError}</p>}

            {sandboxResult && (
              <div className="cab-sandbox-result">
                <div className="cab-sandbox-meta">
                  <span className="cab-badge cab-badge--dark mono">
                    {sandboxResult.matchedCaseCode}
                  </span>
                  <span className="cab-badge">{sandboxResult.matchedCaseTitle}</span>
                  <span
                    className={
                      sandboxResult.guardrailStatus === 'ok'
                        ? 'cab-badge cab-badge--ok'
                        : 'cab-badge cab-badge--warn'
                    }
                  >
                    {sandboxResult.guardrailStatus === 'ok'
                      ? 'Guardrail: OK'
                      : 'Guardrail: Блок'}
                  </span>
                  {sandboxResult.escalationTriggered && (
                    <span className="cab-badge cab-badge--dark">Эскалация</span>
                  )}
                  <span className="mono">{sandboxResult.latencySec} с</span>
                </div>

                <p className="cab-sandbox-note">{sandboxResult.guardrailNote}</p>

                <div className="cab-sandbox-diff">
                  <div className="cab-sandbox-diff-col">
                    <div className="cab-case-col-label">Исходный ввод</div>
                    <p>{sandboxResult.originalInput}</p>
                  </div>
                  <div className="cab-sandbox-diff-col">
                    <div className="cab-case-col-label">Ушло в LLM (PII-щит)</div>
                    <p>{renderRedactedText(sandboxResult.redactedInput)}</p>
                  </div>
                </div>

                <div className="cab-sandbox-reply">
                  <div className="cab-case-col-label">Ответ сборки</div>
                  <p>{sandboxResult.response}</p>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
