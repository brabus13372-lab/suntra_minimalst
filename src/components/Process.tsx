import { useState, type FormEvent } from 'react'
import { motion, type MotionValue } from 'framer-motion'

export function Process({
  opacity,
  y,
  pointerEvents,
}: {
  opacity: MotionValue<number>
  y: MotionValue<number>
  pointerEvents: MotionValue<'auto' | 'none'>
}) {
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const name = String(data.get('name') ?? '').trim()
    const contact = String(data.get('contact') ?? '').trim()

    if (!name || !contact) {
      setError('Заполните имя и способ связи.')
      return
    }

    setError('')
    setSent(true)
  }

  return (
    <motion.section className="process" style={{ opacity, pointerEvents }} aria-label="Персонализация">
      <motion.div className="plaque" style={{ y }}>
        <h2>
          Сила наших агентов в персонализации — опишите свой процесс, предоставьте документ или что должен делать агент,
          а мы сделаем всё за вас и вы удивитесь результату.
        </h2>
        {sent ? (
          <p className="process-done">Заявка принята. Мы свяжемся с вами.</p>
        ) : (
          <form className="process-form" onSubmit={onSubmit} noValidate>
            <label>
              Имя
              <input name="name" type="text" autoComplete="name" />
            </label>
            <label>
              Почта, телефон или Telegram
              <input name="contact" type="text" autoComplete="off" />
            </label>
            <label>
              Опишите идею или прикрепите документ для вашего агента
              <span className="process-idea">
                <textarea name="idea" rows={4} />
                <svg className="process-clip" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    d="M8.2 12.4 14.6 6a3.1 3.1 0 0 1 4.4 4.4l-8.1 8.1a4.6 4.6 0 0 1-6.5-6.5l7.6-7.6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
            </label>
            {error && <p className="process-error">{error}</p>}
            <button className="process-submit" type="submit">
              Автоматизировать мой процесс
            </button>
          </form>
        )}
      </motion.div>
    </motion.section>
  )
}
