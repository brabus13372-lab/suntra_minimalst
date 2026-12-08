import { Link } from 'react-router-dom'
import { PageShell } from '../components/layout/PageShell'
import { SITE } from '../data/site'

export function PrivacyPage() {
  return (
    <PageShell>
      <section className="page-section">
        <div className="page-container">
          <p className="page-eyebrow">Юридическая информация · 152-ФЗ</p>
          <h1 className="page-title">Политика конфиденциальности</h1>
          <p className="page-lead">
            Настоящая политика описывает порядок обработки и защиты персональных данных пользователей сайта {SITE.name}.
          </p>

          <div className="privacy-prose">
            <h2>1. Какие данные мы получаем</h2>
            <p>
              При заполнении форм обратной связи вы можете передать имя, контактные данные (телефон, электронную почту
              или никнейм в Telegram), описание бизнес-процесса и прикреплённые рабочие документы.
            </p>

            <h2>2. Цели обработки</h2>
            <p>
              Данные используются исключительно для связи с вами, подготовки архитектуры и оценки внедрения ИИ-агентов,
              а также заключения договора и NDA по вашему запросу. Мы не передаём данные третьим лицам и не используем
              ваши документы для обучения публичных моделей.
            </p>

            <h2>3. Хранение и удаление данных</h2>
            <p>
              Вы вправе в любой момент запросить уточнение или удаление переданных данных, написав на почту{' '}
              <a href={`mailto:${SITE.contacts.email}`}>{SITE.contacts.email}</a> или в{' '}
              <a href={SITE.contacts.telegramUrl} target="_blank" rel="noreferrer">
                Telegram ({SITE.contacts.telegramHandle})
              </a>
              .
            </p>
          </div>

          <div className="page-actions">
            <Link to="/" className="btn-dark">
              Вернуться на главную
              <span className="btn-arrow" aria-hidden="true">
                →
              </span>
            </Link>
          </div>
        </div>
      </section>
    </PageShell>
  )
}
