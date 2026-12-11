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
          <p className="page-eyebrow">Методология · Безопасность · SLA</p>
          <h1 className="page-title">Внедрение за 5–10 дней с полным контролем данных</h1>
          <p className="page-lead">
            Управляемый инженерный цикл от аудита регламентов до промышленной эксплуатации 24/7. Работаем с заключением
            NDA, соблюдением требований Федерального закона № 152-ФЗ и возможностью развёртывания в изолированном
            контуре заказчика.
          </p>
          <div className="page-actions">
            <button
              type="button"
              className="btn-dark"
              onClick={() => navigate('/about#contact', { state: { focusForm: true, ts: Date.now() } })}
            >
              Запустить пилотное внедрение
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
              <p className="page-eyebrow">01 · Этапы реализации</p>
              <h2 className="section-heading">От аудита процессов до промышленной эксплуатации</h2>
            </div>
            <p className="section-sub">
              На каждом этапе фиксируются измеримые критерии приёмки и предоставляются проверяемые технические
              артефакты.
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
                <div className="timeline-deliverable">Результат этапа: {phase.deliverable}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section page-section--dark noise-surface">
        <div className="page-container">
          <div className="section-head-row">
            <div>
              <p className="page-eyebrow">02 · Информационная безопасность</p>
              <h2 className="section-heading">Архитектура, соответствующая требованиям корпоративной ИБ</h2>
            </div>
            <p className="section-sub">
              Защита конфиденциальной информации, предсказуемость исполнения регламентов и жёсткое разграничение прав
              заложены в базовый контур каждого решения.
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
              <p className="page-eyebrow">03 · Интеграционный контур</p>
              <h2 className="section-heading">Поддерживаемые корпоративные системы и сервисы</h2>
            </div>
            <p className="section-sub">
              Интегрируемся с типовыми облачными платформами и разрабатываем выделенные коннекторы к внутренним ERP/CRM
              через REST, GraphQL и webhooks.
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
              <p className="page-eyebrow">04 · Вопросы и ответы</p>
              <h2 className="section-heading">Ключевые вопросы по внедрению и эксплуатации</h2>
            </div>
          </div>

          <FaqAccordion items={GENERAL_FAQ} />

          <div className="page-actions" style={{ marginTop: '2.25rem' }}>
            <button
              type="button"
              className="btn-dark"
              onClick={() => navigate('/about#contact', { state: { focusForm: true, ts: Date.now() } })}
            >
              Запросить архитектурную оценку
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
