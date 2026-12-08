import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PageShell } from '../components/layout/PageShell'
import { CONSTRUCTOR_PRESETS } from '../data/constructor'
import { CASE_INDUSTRIES, CASES, type IndustryKey } from '../data/cases'

export function CasesPage() {
  const navigate = useNavigate()
  const [industry, setIndustry] = useState<IndustryKey>('all')
  const [agentFilter, setAgentFilter] = useState<string>('all')

  const filtered = CASES.filter((item) => {
    const matchIndustry = industry === 'all' || item.industryKey === industry
    const matchAgent = agentFilter === 'all' || item.agentIds.includes(agentFilter)
    return matchIndustry && matchAgent
  })

  return (
    <PageShell>
      <section className="page-section">
        <div className="page-container">
          <p className="page-eyebrow">Отраслевые внедрения · 06 кейсов</p>
          <h1 className="page-title">Реальные сценарии с измеримым эффектом</h1>
          <p className="page-lead">
            Показываем, как агенты Suntra встраиваются в живые процессы B2B-компаний, e-commerce, клиник, логистики и
            онлайн-образования — с показателями «было → стало».
          </p>

          <div className="filter-groups">
            <div className="filter-group">
              <span className="filter-group-label">Отрасль</span>
              <div className="filter-bar" role="group" aria-label="Фильтр по отраслям">
                {CASE_INDUSTRIES.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={industry === item.key}
                    className={industry === item.key ? 'filter-pill active' : 'filter-pill'}
                    onClick={() => setIndustry(item.key)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="filter-group">
              <span className="filter-group-label">Сценарий</span>
              <div className="filter-bar" role="group" aria-label="Фильтр по сценариям">
                <button
                  type="button"
                  aria-pressed={agentFilter === 'all'}
                  className={agentFilter === 'all' ? 'filter-pill active' : 'filter-pill'}
                  onClick={() => setAgentFilter('all')}
                >
                  Все сценарии
                </button>
                {CONSTRUCTOR_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={agentFilter === preset.id}
                    className={agentFilter === preset.id ? 'filter-pill active' : 'filter-pill'}
                    onClick={() => setAgentFilter(preset.id)}
                  >
                    {preset.title}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="page-section page-section--surface">
        <div className="page-container">
          {filtered.length === 0 ? (
            <div className="case-detail-panel">
              <h2>По выбранному сочетанию фильтров кейсов пока нет</h2>
              <p>Сбросьте один из фильтров или опишите вашу отрасль — подберём релевантную архитектуру на брифинге.</p>
              <div className="page-actions">
                <button
                  type="button"
                  className="btn-dark"
                  onClick={() => {
                    setIndustry('all')
                    setAgentFilter('all')
                  }}
                >
                  Сбросить фильтры
                </button>
              </div>
            </div>
          ) : (
            <div className="cases-grid">
              {filtered.map((item) => (
                <article key={item.slug} className="case-card">
                  <div>
                    <div className="case-card-head">
                      <span className="case-card-industry">
                        {item.index} · {item.industry}
                      </span>
                      <span className="case-card-metric">{item.headlineMetric}</span>
                    </div>

                    <h2>
                      <Link to={`/cases/${item.slug}`} className="case-card-title-link">
                        {item.title}
                      </Link>
                    </h2>
                    <p className="case-card-client">{item.clientType}</p>
                    <p className="case-card-summary">{item.summary}</p>
                  </div>

                  <div>
                    <table className="ba-table" aria-label="Показатели до и после внедрения">
                      <thead>
                        <tr>
                          <th>Метрика</th>
                          <th>Было</th>
                          <th>Стало</th>
                        </tr>
                      </thead>
                      <tbody>
                        {item.beforeAfter.map((row) => (
                          <tr key={row.label}>
                            <td>{row.label}</td>
                            <td className="ba-before">{row.before}</td>
                            <td className="ba-after">{row.after}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    <div className="case-card-foot" style={{ marginTop: '1rem' }}>
                      <span>Запуск: {item.launchTime}</span>
                      <span className="case-card-open">
                        Разбор кейса{' '}
                        <span className="btn-arrow" aria-hidden="true">
                          →
                        </span>
                      </span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="page-section page-section--dark noise-surface page-section--compact">
        <div className="page-container">
          <div className="section-head-row" style={{ marginBottom: 0 }}>
            <div>
              <p className="page-eyebrow">Ваш сценарий</p>
              <h2 className="section-heading">Не нашли свою нишу? Соберём архитектуру под ваш процесс</h2>
            </div>
            <div className="page-actions" style={{ marginTop: 0 }}>
              <Link to="/constructor" className="btn-light">
                Собрать в конструкторе
                <span className="btn-arrow" aria-hidden="true">
                  →
                </span>
              </Link>
              <button
                type="button"
                className="btn-ghost-dark"
                onClick={() => navigate('/about#contact', { state: { focusForm: true, ts: Date.now() } })}
              >
                Обсудить задачу
              </button>
            </div>
          </div>
        </div>
      </section>
    </PageShell>
  )
}
