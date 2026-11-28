import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { motion, type MotionValue } from 'framer-motion'

const STEPS = [
  { num: '01', title: 'Брифинг', text: 'Разбираем задачи и регламент' },
  { num: '02', title: 'Сборка', text: 'Обучаем за 5–10 дней' },
  { num: '03', title: 'Запуск', text: 'Подключаем и ведём 24/7' },
]

export function Process({
  opacity,
  y,
  pointerEvents,
  selectedAgent,
  onClearAgent,
}: {
  opacity: MotionValue<number>
  y: MotionValue<number>
  pointerEvents: MotionValue<'auto' | 'none'>
  selectedAgent: string | null
  onClearAgent: () => void
}) {
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [fileName, setFileName] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    setFileName(file ? file.name : null)
  }

  function clearFile() {
    setFileName(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const name = String(data.get('name') ?? '').trim()
    const contact = String(data.get('contact') ?? '').trim()

    if (!name || !contact) {
      setError('Заполните имя и удобный способ связи.')
      return
    }

    setError('')
    setSent(true)
  }

  return (
    <motion.section className="process" style={{ opacity, pointerEvents }} aria-label="Персонализация">
      <motion.div className="plaque" style={{ y }}>
        <p className="plaque-eyebrow">Индивидуальная разработка</p>
        <h2>Сила наших агентов — в персонализации</h2>
        <p className="plaque-lead">
          Опишите ваш процесс или прикрепите документ — мы настроим, обучим и подключим агента к вашим сервисам,
          а вы получите готовый результат без нагрузки на команду.
        </p>

        <div className="plaque-steps" aria-label="Этапы внедрения">
          {STEPS.map((step) => (
            <div className="plaque-step" key={step.num}>
              <span className="plaque-step-num">{step.num}</span>
              <span className="plaque-step-title">{step.title}</span>
              <span className="plaque-step-text">{step.text}</span>
            </div>
          ))}
        </div>

        {sent ? (
          <div className="process-done-box">
            <p className="process-done">Заявка принята. Свяжемся с вами в ближайшее время и предложим архитектуру агента.</p>
            <button
              type="button"
              className="process-reset"
              onClick={() => {
                setSent(false)
                setFileName(null)
              }}
            >
              Отправить ещё одну задачу
            </button>
          </div>
        ) : (
          <form className="process-form" onSubmit={onSubmit} noValidate>
            {selectedAgent && (
              <div className="process-selected">
                <span>Направление: {selectedAgent}</span>
                <button type="button" onClick={onClearAgent} aria-label="Убрать выбранного агента">
                  ×
                </button>
              </div>
            )}
            <div className="process-row">
              <label>
                Имя
                <input name="name" type="text" autoComplete="name" placeholder="Как к вам обращаться" />
              </label>
              <label>
                Почта, телефон или Telegram
                <input name="contact" type="text" autoComplete="off" placeholder="@username или +7 ..." />
              </label>
            </div>
            <label>
              Опишите задачу или прикрепите регламент
              <span className="process-idea">
                <textarea
                  name="idea"
                  rows={3}
                  placeholder={
                    selectedAgent
                      ? `Расскажите, как должен работать «${selectedAgent.toLowerCase()}» в вашей компании...`
                      : 'Например: нужно отвечать клиентам в Telegram и передавать заявки в CRM...'
                  }
                />
                <input
                  ref={fileRef}
                  type="file"
                  name="document"
                  className="sr-only"
                  onChange={onFileChange}
                  accept=".pdf,.doc,.docx,.txt,.md,.xlsx,.csv"
                />
                <button
                  type="button"
                  className="process-clip-btn"
                  onClick={() => fileRef.current?.click()}
                  title="Прикрепить документ"
                  aria-label="Прикрепить документ"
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
              </span>
              {fileName && (
                <span className="process-file">
                  <span className="process-file-name">{fileName}</span>
                  <button type="button" onClick={clearFile} aria-label="Удалить файл">
                    ×
                  </button>
                </span>
              )}
            </label>
            {error && <p className="process-error">{error}</p>}
            <div className="process-actions">
              <button className="process-submit" type="submit">
                Автоматизировать процесс
                <span className="btn-arrow" aria-hidden="true">
                  →
                </span>
              </button>
              <span className="process-note">Ответим в течение 2 часов</span>
            </div>
          </form>
        )}
      </motion.div>
    </motion.section>
  )
}
