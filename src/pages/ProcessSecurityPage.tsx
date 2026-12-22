import { Link, useNavigate } from 'react-router-dom'
import { FaqAccordion } from '../components/interactive/FaqAccordion'
import { PageShell } from '../components/layout/PageShell'
import { GENERAL_FAQ, INTEGRATION_GROUPS, PROCESS_TIMELINE, SECURITY_PILLARS } from '../data/process'

export function ProcessSecurityPage() {
  const navigate = useNavigate()

  return (
    <PageShell>
      <section className="page-section">
        <div className="page-container">
          <p className="page-eyebrow">Процесс · ИБ · SLA</p>
          <h1 className="page-title">Запуск за 5–10 дней с контролем данных</h1>
          <p className="page-lead">
            От аудита регламентов до прода 24/7. Работаем по NDA, в контуре 152-ФЗ или on-premise.
          </p>
          <div className="page-actions">
            <button
              type="button"
              className="btn-dark"
              onClick={() => navigate('/about#contact', { state: { focusForm: true, ts: Date.now() } })}
            >
              Запустить пилот
              <span className="btn-arrow" aria-hidden="true">
                →
              </span>
            </button>
            <Link to="/audit" className="btn-ghost-light">
              Диагностика контура
            </Link>
          </div>
        </div>
      </section>

      <section className="page-section page-section--surface">
        <div className="page-container">
          <div className="section-head-row">
            <div>
              <p className="page-eyebrow">01 · Этапы запуска</p>
              <h2 className="section-heading">От аудита до прода за 4 шага</h2>
            </div>
            <p className="section-sub">
              На каждом этапе — понятный результат и чек-лист приёмки.
            </p>
          </div>

          <div className="timeline-grid">
            {PROCESS_TIMELINE.map((phase) => (
              <div key={phase.step} className="timeline-card">
                <div>
                  <div className="timeline-top">
                    <span>ЭТАП {phase.step}</span>
                    <span>{phase.duration}</span>
                  </div>
                  <h3>{phase.title}</h3>
                  <p>{phase.text}</p>
                </div>
                <div className="timeline-deliverable">Итог: {phase.deliverable}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section page-section--dark noise-surface">
        <div className="page-container">
          <div className="section-head-row">
            <div>
              <p className="page-eyebrow">02 · Безопасность</p>
              <h2 className="section-heading">Защита на уровне корпоративной ИБ</h2>
            </div>
            <p className="section-sub">
              Контроль прав, локализация ПДн и аудит-лог заложены в базовый контур.
            </p>
          </div>

          <div className="security-grid">
            {SECURITY_PILLARS.map((item) => (
              <div key={item.code} className="security-card">
                <span className="security-code">{item.code}</span>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section">
        <div className="page-container">
          <div className="section-head-row">
            <div>
              <p className="page-eyebrow">03 · Интеграции</p>
              <h2 className="section-heading">Стек и корпоративные системы</h2>
            </div>
            <p className="section-sub">
              Подключаем готовые сервисы и пишем коннекторы к внутренним ERP/CRM через REST, GraphQL и webhooks.
            </p>
          </div>

          <div className="integrations-grid">
            {INTEGRATION_GROUPS.map((group) => (
              <div key={group.category} className="integration-group">
                <h3>{group.category}</h3>
                <div className="tag-list">
                  {group.items.map((tool) => (
                    <span key={tool} className="tag-chip">
                      {tool}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section page-section--surface">
        <div className="page-container">
          <div className="section-head-row">
            <div>
              <p className="page-eyebrow">04 · FAQ</p>
              <h2 className="section-heading">Частые вопросы по запуску</h2>
            </div>
          </div>

          <FaqAccordion items={GENERAL_FAQ} />

          <div className="page-actions" style={{ marginTop: '2.25rem' }}>
            <button
              type="button"
              className="btn-dark"
              onClick={() => navigate('/about#contact', { state: { focusForm: true, ts: Date.now() } })}
            >
              Запросить оценку пилота
              <span className="btn-arrow" aria-hidden="true">
                →
              </span>
            </button>
          </div>
        </div>
      </section>
    </PageShell>
  )
}
