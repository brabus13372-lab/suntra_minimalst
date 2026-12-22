import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { PageShell } from '../components/layout/PageShell'

export function NotFoundPage() {
  useEffect(() => {
    document.title = '404 — Страница не найдена · Suntra'
  }, [])

  return (
    <PageShell>
      <section className="page-section">
        <div className="page-container">
          <p className="page-eyebrow">Ошибка 404</p>
          <h1 className="page-title">Страница не найдена</h1>
          <p className="page-lead">
            Такой страницы нет. Вернитесь на главную или откройте конструктор агента.
          </p>
          <div className="page-actions">
            <Link to="/" className="btn-dark">
              На главную
              <span className="btn-arrow" aria-hidden="true">
                →
              </span>
            </Link>
            <Link to="/constructor" className="btn-ghost-light">
              Конструктор агента
            </Link>
          </div>
        </div>
      </section>
    </PageShell>
  )
}
