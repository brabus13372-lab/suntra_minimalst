import { useEffect } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { PageShell } from '../components/layout/PageShell'
import { getPresetById } from '../data/constructor'
import { CASES, getCaseBySlug } from '../data/cases'
import { NotFoundPage } from './NotFoundPage'

export function CaseDetailPage() {
  const { slug } = useParams()
  const navigate = useNavigate()
  const item = getCaseBySlug(slug)

  useEffect(() => {
    if (item) {
      document.title = `${item.industry}: ${item.headlineMetric} — Suntra`
    }
  }, [item])

  if (!item) {
    return <NotFoundPage />
  }

  const currentIdx = CASES.findIndex((c) => c.slug === item.slug)
  const prevCase = CASES[(currentIdx - 1 + CASES.length) % CASES.length]
  const nextCase = CASES[(currentIdx + 1) % CASES.length]

  const involvedPresets = item.agentIds
    .map((id) => getPresetById(id))
    .filter((preset): preset is NonNullable<typeof preset> => Boolean(preset))

  const handleSimilarRequest = () => {
    const primaryPreset = involvedPresets[0]?.title
    const note = `Интересует похожий сценарий как в кейсе «${item.title}» (${item.industry}, результат: ${item.headlineMetric}).`
    navigate('/about#contact', {
      state: {
        focusForm: true,
        agent: primaryPreset,
        note,
        ts: Date.now(),
      },
    })
  }

  return (
    <PageShell>
      <section className="page-section">
        <div className="page-container">
          <nav className="breadcrumbs" aria-label="Хлебные крошки">
            <Link to="/">Главная</Link>
            <span className="breadcrumbs-sep" aria-hidden="true">
              /
            </span>
            <Link to="/cases">Кейсы</Link>
            <span className="breadcrumbs-sep" aria-hidden="true">
              /
            </span>
            <span aria-current="page">
              {item.index} {item.industry}
            </span>
          </nav>

          <p className="page-eyebrow">
            Кейс {item.index} · {item.industry} · Запуск за {item.launchTime}
          </p>
          <h1 className="page-title">{item.title}</h1>
          <p className="page-lead">{item.summary}</p>

          <div className="page-actions">
            <button type="button" className="btn-dark" onClick={handleSimilarRequest}>
              Хочу похожий результат
              <span className="btn-arrow" aria-hidden="true">
                →
              </span>
            </button>
            <Link to="/cases" className="btn-ghost-light">
              Все кейсы
            </Link>
          </div>
        </div>
      </section>

      <section className="page-section page-section--dark noise-surface">
        <div className="page-container">
          <div className="section-head-row">
            <div>
              <p className="page-eyebrow">Измеримый эффект · Было → Стало</p>
              <h2 className="section-heading">{item.headlineMetric}</h2>
            </div>
            <p className="section-sub">{item.clientType}</p>
          </div>

          <div className="ba-cards-grid">
            {item.beforeAfter.map((row) => (
              <div key={row.label} className="ba-card">
                <p className="ba-card-label">{row.label}</p>
                <div className="ba-card-values">
                  <span className="ba-card-old">{row.before}</span>
                  <span aria-hidden="true">→</span>
                  <span className="ba-card-new">{row.after}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section page-section--surface">
        <div className="page-container">
          <div className="case-detail-grid">
            <div className="case-detail-panel">
              <p className="page-eyebrow">01 · Контекст и узкое горлышко</p>
              <h2>Задача до внедрения</h2>
              <p>{item.challenge}</p>
            </div>
            <div className="case-detail-panel">
              <p className="page-eyebrow">02 · Инженерная реализация</p>
              <h2>Архитектура решения Suntra</h2>
              <p>{item.solution}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="page-section">
        <div className="page-container">
          <div className="case-detail-grid">
            <div>
              <p className="page-eyebrow">Собрать похожий в конструкторе</p>
              <div className="tag-list">
                {involvedPresets.map((preset) => (
                  <Link key={preset.id} to={`/constructor?preset=${preset.id}`} className="tag-chip">
                    {preset.index} · {preset.title} →
                  </Link>
                ))}
              </div>
            </div>

            <div>
              <p className="page-eyebrow">Стек интеграций</p>
              <div className="tag-list">
                {item.stack.map((tech) => (
                  <span key={tech} className="tag-chip">
                    {tech}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="page-section page-section--compact">
        <div className="page-container">
          <nav className="pager-bar" aria-label="Навигация по кейсам">
            <Link to={`/cases/${prevCase.slug}`} className="pager-link">
              <span className="pager-dir">← Предыдущий кейс · {prevCase.index}</span>
              <span className="pager-title">{prevCase.industry}: {prevCase.headlineMetric}</span>
            </Link>
            <Link to={`/cases/${nextCase.slug}`} className="pager-link pager-link--next">
              <span className="pager-dir">Следующий кейс · {nextCase.index} →</span>
              <span className="pager-title">{nextCase.industry}: {nextCase.headlineMetric}</span>
            </Link>
          </nav>
        </div>
      </section>
    </PageShell>
  )
}
