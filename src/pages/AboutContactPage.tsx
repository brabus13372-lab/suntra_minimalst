import { LeadForm } from '../components/forms/LeadForm'
import { PageShell } from '../components/layout/PageShell'
import { ABOUT_PRINCIPLES } from '../data/process'
import { SITE } from '../data/site'

export function AboutContactPage() {
  return (
    <PageShell>
      <section className="page-section">
        <div className="page-container">
          <p className="page-eyebrow">О компании Suntra</p>
          <h1 className="page-title">Инженерный подход к автономной автоматизации</h1>
          <p className="page-lead">
            Мы проектируем ИИ-агентов как надёжные программные узлы бизнеса — без визуального шума, с жёстким
            следованием регламентам, прозрачной аналитикой и измеримым возвратом инвестиций.
          </p>
        </div>
      </section>

      <section className="page-section page-section--surface">
        <div className="page-container">
          <div className="section-head-row">
            <div>
              <p className="page-eyebrow">Философия и принципы</p>
              <h2 className="section-heading">Как мы строим продукты для клиентов</h2>
            </div>
          </div>

          <div className="principles-grid">
            {ABOUT_PRINCIPLES.map((item) => (
              <div key={item.index} className="principle-card">
                <span className="pipeline-num">{item.index}</span>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section page-section--dark noise-surface" id="contact">
        <div className="page-container">
          <div className="contact-grid">
            <div>
              <p className="page-eyebrow">Прямая связь</p>
              <h2 className="section-heading">Обсудим ваш процесс напрямую</h2>
              <p className="page-lead">
                Оставьте бриф справа или напишите нам в любой удобный канал — ответим в течение 2 часов в рабочее
                время, разберём задачу и предложим план пилота.
              </p>

              <div className="contact-channels">
                <a
                  href={SITE.contacts.telegramUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="contact-channel-card"
                >
                  <span className="contact-channel-label">Telegram · Самый быстрый ответ</span>
                  <span className="contact-channel-val mono">{SITE.contacts.telegramHandle} →</span>
                </a>
                <a href={`mailto:${SITE.contacts.email}`} className="contact-channel-card">
                  <span className="contact-channel-label">Электронная почта</span>
                  <span className="contact-channel-val mono">{SITE.contacts.email}</span>
                </a>
                {SITE.contacts.phone && (
                  <a
                    href={`tel:${SITE.contacts.phone.replace(/[^\d+]/g, '')}`}
                    className="contact-channel-card"
                  >
                    <span className="contact-channel-label">Телефон</span>
                    <span className="contact-channel-val mono">{SITE.contacts.phone}</span>
                  </a>
                )}
                <div className="contact-channel-card">
                  <span className="contact-channel-label">География</span>
                  <span className="contact-channel-val">{SITE.contacts.location}</span>
                </div>
              </div>
            </div>

            <div className="contact-form-panel">
              <p className="plaque-eyebrow">Расширенный бриф</p>
              <h3 style={{ fontSize: '1.3rem', letterSpacing: '-0.025em' }}>Расскажите о задаче</h3>

              <LeadForm
                source="about_contact_brief"
                submitLabel="Отправить бриф"
                showAgentSelect
                ideaRows={4}
                ideaLabel="Опишите процесс или прикрепите регламент"
                ideaPlaceholder="Опишите каналы, текущую CRM/1С и что именно нужно автоматизировать..."
                doneResetLabel="Отправить ещё одну заявку"
              />
            </div>
          </div>
        </div>
      </section>
    </PageShell>
  )
}
