import { useEffect } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AgentSandbox } from '../components/interactive/AgentSandbox'
import { FaqAccordion } from '../components/interactive/FaqAccordion'
import { PageShell } from '../components/layout/PageShell'
import { AGENTS, getAgentById } from '../data/agents'
import { NotFoundPage } from './NotFoundPage'

export function AgentDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const agent = getAgentById(id)

  useEffect(() => {
    if (agent) {
      document.title = `${agent.title} — Suntra`
    }
  }, [agent])

  if (!agent) {
    return <NotFoundPage />
  }

  const currentIndex = AGENTS.findIndex((item) => item.id === agent.id)
  const prevAgent = AGENTS[(currentIndex - 1 + AGENTS.length) % AGENTS.length]
  const nextAgent = AGENTS[(currentIndex + 1) % AGENTS.length]

  return (
    <PageShell>
      <section className="page-section">
        <div className="page-container">
          <nav className="breadcrumbs" aria-label="Хлебные крошки">
            <Link to="/">Главная</Link>
            <span className="breadcrumbs-sep" aria-hidden="true">
              /
            </span>
            <Link to="/agents">Агенты</Link>
            <span className="breadcrumbs-sep" aria-hidden="true">
              /
            </span>
            <span aria-current="page">
              {agent.index} {agent.title}
            </span>
          </nav>

          <p className="page-eyebrow">
            Агент {agent.index} · {agent.channel}
          </p>
          <h1 className="page-title">{agent.title}</h1>
          <p className="page-lead">{agent.detail}</p>

          <div className="page-actions">
            <button
              type="button"
              className="btn-dark"
              onClick={() => navigate('/', { state: { screen: 2, agent: agent.title } })}
            >
              {agent.cta}
              <span className="btn-arrow" aria-hidden="true">
                →
              </span>
            </button>
            <Link to="/roi" className="btn-ghost-light">
              Рассчитать окупаемость
            </Link>
          </div>

          <div className="agent-hero-meta">
            <div className="agent-hero-stat">
              <span className="agent-hero-stat-label">Ключевой эффект</span>
              <span className="agent-hero-stat-val mono">{agent.metric}</span>
            </div>
            <div className="agent-hero-stat">
              <span className="agent-hero-stat-label">Срок запуска пилота</span>
              <span className="agent-hero-stat-val mono">{agent.launchTime}</span>
            </div>
            <div className="agent-hero-stat">
              <span className="agent-hero-stat-label">Ключевые функции</span>
              <span className="agent-hero-stat-val">{agent.features[0]}</span>
            </div>
          </div>
        </div>
      </section>

      <section className="page-section page-section--dark noise-surface">
        <div className="page-container">
          <div className="section-head-row">
            <div>
              <p className="page-eyebrow">Интерактивная симуляция · Песочница</p>
              <h2 className="section-heading">Посмотрите, как агент работает в реальном времени</h2>
            </div>
            <p className="section-sub">
              Слева — живой поток общения или документов, справа — синхронное заполнение ваших систем и лог вызванных
              инструментов.
            </p>
          </div>

          <AgentSandbox scenarios={agent.sandboxScenarios} />
        </div>
      </section>

      <section className="page-section">
        <div className="page-container">
          <div className="section-head-row">
            <div>
              <p className="page-eyebrow">Архитектура процесса</p>
              <h2 className="section-heading">Как это работает внутри</h2>
            </div>
            <p className="section-sub">
              Детерминированный конвейер с проверками регламентов, ограничениями и прозрачной передачей контекста.
            </p>
          </div>

          <div className="pipeline-grid">
            {agent.pipeline.map((item) => (
              <div key={item.step} className="pipeline-step">
                <span className="pipeline-num">{item.step}</span>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section page-section--surface">
        <div className="page-container">
          <div className="section-head-row">
            <div>
              <p className="page-eyebrow">Сценарии и стек</p>
              <h2 className="section-heading">Где агент даёт максимальный результат</h2>
            </div>
          </div>

          <div className="bundle-grid" style={{ marginBottom: '2.25rem' }}>
            {agent.useCases.map((uc, idx) => (
              <div key={uc.title} className="pipeline-step">
                <span className="pipeline-num">0{idx + 1}</span>
                <h3>{uc.title}</h3>
                <p>{uc.text}</p>
              </div>
            ))}
          </div>

          <div>
            <p className="page-eyebrow">Поддерживаемые интеграции</p>
            <div className="tag-list">
              {agent.integrations.map((tool) => (
                <span key={tool} className="tag-chip">
                  {tool}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="page-section">
        <div className="page-container">
          <div className="section-head-row">
            <div>
              <p className="page-eyebrow">Вопросы и ответы</p>
              <h2 className="section-heading">Частые вопросы по этому агенту</h2>
            </div>
          </div>
          <FaqAccordion items={agent.faq} />
        </div>
      </section>

      <section className="page-section page-section--compact">
        <div className="page-container">
          <nav className="pager-bar" aria-label="Навигация по агентам">
            <Link to={`/agents/${prevAgent.id}`} className="pager-link">
              <span className="pager-dir">← Предыдущий агент · {prevAgent.index}</span>
              <span className="pager-title">{prevAgent.title}</span>
            </Link>
            <Link to={`/agents/${nextAgent.id}`} className="pager-link pager-link--next">
              <span className="pager-dir">Следующий агент · {nextAgent.index} →</span>
              <span className="pager-title">{nextAgent.title}</span>
            </Link>
          </nav>
        </div>
      </section>
    </PageShell>
  )
}
