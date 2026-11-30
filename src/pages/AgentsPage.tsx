import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AgentIcon } from '../components/AgentCard'
import { PageShell } from '../components/layout/PageShell'
import { AGENT_BUNDLES, AGENT_CATEGORIES, AGENTS, type AgentCategory } from '../data/agents'

export function AgentsPage() {
  const navigate = useNavigate()
  const [category, setCategory] = useState<'all' | AgentCategory>('all')

  const filtered = category === 'all' ? AGENTS : AGENTS.filter((item) => item.category === category)

  return (
    <PageShell>
      <section className="page-section">
        <div className="page-container">
          <p className="page-eyebrow">Каталог решений · 06 агентов</p>
          <h1 className="page-title">Автономные ИИ-агенты под каждый узел бизнеса</h1>
          <p className="page-lead">
            Каждый агент проектируется под ваши регламенты, стиль общения и учётные системы. Выберите направление,
            чтобы изучить архитектуру, интеграции и живую симуляцию работы.
          </p>

          <div className="filter-bar" role="group" aria-label="Фильтр по категориям агентов">
            {AGENT_CATEGORIES.map((item) => (
              <button
                key={item.key}
                type="button"
                aria-pressed={category === item.key}
                className={category === item.key ? 'filter-pill active' : 'filter-pill'}
                onClick={() => setCategory(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section page-section--surface">
        <div className="page-container">
          <div className="catalog-grid">
            {filtered.map((agent) => (
              <article key={agent.id} className="catalog-card">
                <div>
                  <div className="catalog-card-top">
                    <div className="catalog-card-meta">
                      <span>{agent.index}</span>
                      <span>·</span>
                      <span>{agent.channel}</span>
                    </div>
                    <span className="catalog-card-icon">
                      <AgentIcon kind={agent.kind} />
                    </span>
                  </div>

                  <h2>{agent.title}</h2>
                  <p className="catalog-card-desc">{agent.detail}</p>

                  <ul className="catalog-card-features">
                    {agent.features.map((feat) => (
                      <li key={feat}>{feat}</li>
                    ))}
                  </ul>
                </div>

                <div className="catalog-card-footer">
                  <div className="catalog-card-stats">
                    <span className="tag-chip">{agent.metric}</span>
                    <span className="tag-chip">{agent.launchTime}</span>
                  </div>

                  <div className="catalog-card-actions">
                    <button
                      type="button"
                      className="btn-ghost-light"
                      onClick={() => navigate('/', { state: { screen: 2, agent: agent.title } })}
                    >
                      Внедрить
                    </button>
                    <Link to={`/agents/${agent.id}`} className="catalog-link-btn">
                      Подробнее
                      <span className="btn-arrow" aria-hidden="true">
                        →
                      </span>
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section page-section--dark noise-surface">
        <div className="page-container">
          <div className="section-head-row">
            <div>
              <p className="page-eyebrow">Мультиагентные связки</p>
              <h2 className="section-heading">Комбинация агентов усиливает эффект</h2>
            </div>
            <p className="section-sub">
              Агенты Suntra обмениваются контекстом между собой: входящий звонок или сообщение автоматически запускает
              сборку документа, обновление CRM и утренний отчёт руководителя.
            </p>
          </div>

          <div className="bundle-grid">
            {AGENT_BUNDLES.map((bundle) => (
              <div key={bundle.code} className="bundle-card">
                <div>
                  <span className="bundle-code">{bundle.code}</span>
                  <h3>{bundle.title}</h3>
                  <div className="bundle-chain">
                    {bundle.chain.map((stepName, idx) => (
                      <span key={stepName} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                        <Link to={`/agents/${bundle.agentIds[idx]}`} className="bundle-node">
                          {stepName}
                        </Link>
                        {idx < bundle.chain.length - 1 && (
                          <span className="bundle-arrow" aria-hidden="true">
                            →
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
                <p className="bundle-effect">{bundle.effect}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section page-section--compact">
        <div className="page-container">
          <div className="section-head-row" style={{ marginBottom: 0 }}>
            <div>
              <p className="page-eyebrow">Следующий шаг</p>
              <h2 className="section-heading">Посчитайте экономию для вашей команды</h2>
            </div>
            <div className="page-actions" style={{ marginTop: 0 }}>
              <Link to="/roi" className="btn-dark">
                Открыть ROI-калькулятор
                <span className="btn-arrow" aria-hidden="true">
                  →
                </span>
              </Link>
              <Link to="/cases" className="btn-ghost-light">
                Смотреть кейсы
              </Link>
            </div>
          </div>
        </div>
      </section>
    </PageShell>
  )
}
