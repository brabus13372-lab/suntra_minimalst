import { Link, useNavigate } from 'react-router-dom'
import { ContourAuditLab } from '../components/interactive/ContourAuditLab'
import { PageShell } from '../components/layout/PageShell'

export function AuditLabPage() {
  const navigate = useNavigate()

  return (
    <PageShell>
      <section className="page-section">
        <div className="page-container">
          <p className="page-eyebrow">Инженерный разбор · Архитектура и контроль</p>
          <h1 className="page-title">Диагностика контура и лаборатория контроля</h1>
          <p className="page-lead">
            Оцените готовность вашего процесса к пилотному запуску, получите схему прохождения данных с учётом 152-ФЗ
            и проверьте поведение защитного слоя на критических сценариях до старта разработки.
          </p>
        </div>
      </section>

      <ContourAuditLab />

      <section className="page-section page-section--compact">
        <div className="page-container">
          <div className="section-head-row" style={{ marginBottom: 0 }}>
            <div>
              <p className="page-eyebrow">Следующий шаг</p>
              <h2 className="section-heading">Готовы зафиксировать архитектуру и регламент пилота?</h2>
            </div>
            <div className="page-actions" style={{ marginTop: 0 }}>
              <button
                type="button"
                className="btn-dark"
                onClick={() => navigate('/about#contact', { state: { focusForm: true, ts: Date.now() } })}
              >
                Запросить технический аудит
                <span className="btn-arrow" aria-hidden="true">
                  →
                </span>
              </button>
              <Link to="/process" className="btn-ghost-light">
                Регламент внедрения и ИБ
              </Link>
            </div>
          </div>
        </div>
      </section>
    </PageShell>
  )
}
