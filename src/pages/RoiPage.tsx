import { Link } from 'react-router-dom'
import { RoiCalculator } from '../components/interactive/RoiCalculator'
import { PageShell } from '../components/layout/PageShell'

export function RoiPage() {
  return (
    <PageShell>
      <section className="page-section">
        <div className="page-container">
          <p className="page-eyebrow">Калькулятор окупаемости · ROI</p>
          <h1 className="page-title">Сколько времени и бюджета сэкономит агент</h1>
          <p className="page-lead">
            Задайте параметры вашей текущей нагрузки — калькулятор в реальном времени покажет высвобожденные часы
            команды, экономию ФОТ и ориентировочный срок окупаемости пилота.
          </p>
        </div>
      </section>

      <section className="page-section page-section--surface">
        <div className="page-container">
          <RoiCalculator />
        </div>
      </section>

      <section className="page-section page-section--dark noise-surface">
        <div className="page-container">
          <div className="section-head-row">
            <div>
              <p className="page-eyebrow">Из чего складывается эффект</p>
              <h2 className="section-heading">Три источника возврата инвестиций</h2>
            </div>
            <div className="page-actions" style={{ marginTop: 0 }}>
              <Link to="/cases" className="btn-ghost-dark">
                Кейсы с реальными цифрами →
              </Link>
            </div>
          </div>

          <div className="bundle-grid">
            <div className="security-card">
              <span className="security-code">01 · ВРЕМЯ КОМАНДЫ</span>
              <h3>Снятие однотипной рутины</h3>
              <p>
                Менеджеры, юристы и операторы перестают тратить 50–80% дня на копирование реквизитов, шаблонные ответы
                и ручное заполнение карточек CRM.
              </p>
            </div>
            <div className="security-card">
              <span className="security-code">02 · СКОРОСТЬ РЕАКЦИИ</span>
              <h3>Рост конверсии входящего потока</h3>
              <p>
                Ответ за 3–5 секунд 24/7 в чате или по телефону удерживает горячих клиентов, которые иначе уходят к
                конкуренту в первые 15 минут.
              </p>
            </div>
            <div className="security-card">
              <span className="security-code">03 · МАСШТАБИРОВАНИЕ</span>
              <h3>Рост объёма без найма штата</h3>
              <p>
                В сезонные пики и при росте рекламного трафика нагрузка обрабатывается параллельно без найма, обучения и
                выгорания новых сотрудников.
              </p>
            </div>
          </div>
        </div>
      </section>
    </PageShell>
  )
}
