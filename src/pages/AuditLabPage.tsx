import { useSearchParams } from 'react-router-dom'
import { ContourAuditLab, type AuditTabId } from '../components/interactive/ContourAuditLab'
import { PageShell } from '../components/layout/PageShell'

export function AuditLabPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab: AuditTabId = searchParams.get('tab') === 'stress' ? 'stress-test' : 'diagnostics'

  const handleTabChange = (nextTab: AuditTabId) => {
    const next = new URLSearchParams(searchParams)
    if (nextTab === 'stress-test') {
      next.set('tab', 'stress')
    } else {
      next.delete('tab')
    }
    setSearchParams(next, { replace: true })
  }

  return (
    <PageShell>
      <section className="page-section audit-hero">
        <div className="page-container">
          <div className="audit-hero-row">
            <div className="audit-hero-copy">
              <h1 className="page-title audit-hero-title">Диагностика контура</h1>
              <p className="audit-hero-lead">
                Оцените готовность процесса к пилоту и проверьте, как защита держит провокации.
              </p>
            </div>

            <div className="audit-tabs" role="tablist" aria-label="Режим диагностики">
              <button
                id="audit-tab-diagnostics"
                type="button"
                role="tab"
                aria-selected={activeTab === 'diagnostics'}
                aria-controls="audit-panel-diagnostics"
                className={activeTab === 'diagnostics' ? 'audit-tab is-active' : 'audit-tab'}
                onClick={() => handleTabChange('diagnostics')}
              >
                Диагностика
              </button>
              <button
                id="audit-tab-stress-test"
                type="button"
                role="tab"
                aria-selected={activeTab === 'stress-test'}
                aria-controls="audit-panel-stress-test"
                className={activeTab === 'stress-test' ? 'audit-tab is-active' : 'audit-tab'}
                onClick={() => handleTabChange('stress-test')}
              >
                Стресс-тест
              </button>
            </div>
          </div>
        </div>
      </section>

      <ContourAuditLab activeTab={activeTab} onTabChange={handleTabChange} />
    </PageShell>
  )
}
