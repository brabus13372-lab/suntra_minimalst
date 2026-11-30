import { Link } from 'react-router-dom'
import { AGENTS } from '../../data/agents'
import { NAV_ITEMS, SITE } from '../../data/site'
import { BrandLogo } from './BrandLogo'

export function Footer() {
  return (
    <footer className="site-footer noise-surface">
      <div className="site-footer-inner">
        <div className="site-footer-top">
          <div className="site-footer-brand">
            <Link to="/" aria-label="Suntra — на главную">
              <BrandLogo />
            </Link>
            <p className="site-footer-desc">{SITE.description}</p>
          </div>

          <div className="site-footer-col">
            <h3>Навигация</h3>
            <ul className="site-footer-links">
              <li>
                <Link to="/">Главная</Link>
              </li>
              {NAV_ITEMS.map((item) => (
                <li key={item.to}>
                  <Link to={item.to}>{item.label}</Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="site-footer-col">
            <h3>Агенты</h3>
            <ul className="site-footer-links">
              {AGENTS.map((agent) => (
                <li key={agent.id}>
                  <Link to={`/agents/${agent.id}`}>{agent.title}</Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="site-footer-col">
            <h3>Контакты</h3>
            <ul className="site-footer-links">
              <li>
                <a href={SITE.contacts.telegramUrl} target="_blank" rel="noreferrer">
                  Telegram: {SITE.contacts.telegramHandle}
                </a>
              </li>
              <li>
                <a href={`mailto:${SITE.contacts.email}`}>{SITE.contacts.email}</a>
              </li>
              {SITE.contacts.phone && (
                <li>
                  <a href={`tel:${SITE.contacts.phone.replace(/[^\d+]/g, '')}`}>{SITE.contacts.phone}</a>
                </li>
              )}
              <li>
                <Link to="/" state={{ screen: 2 }}>
                  Оставить заявку →
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="site-footer-bottom">
          <span className="mono">
            © {SITE.legal.year} {SITE.legal.company}. {SITE.contacts.location}
          </span>
          <div className="site-footer-legal">
            <Link to="/privacy">Политика конфиденциальности</Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
