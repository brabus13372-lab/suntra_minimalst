import { useEffect, useRef } from 'react'
import { AnimatePresence, motion, useTransform } from 'framer-motion'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useHomeChrome } from '../../context/HomeChromeContext'
import { NAV_ITEMS, SITE } from '../../data/site'
import { BrandLogo } from './BrandLogo'

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function Header() {
  const location = useLocation()
  const navigate = useNavigate()
  const { darkProgress, isDark, resetChrome, menuOpen, setMenuOpen, goToHomeScreen } = useHomeChrome()
  const burgerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const wasMenuOpenRef = useRef(false)

  const isHome = location.pathname === '/'
  const isPortalRoute = location.pathname.startsWith('/portal')
  const inkColor = useTransform(darkProgress, [0, 1], ['#000000', '#ffffff'])

  useEffect(() => {
    setMenuOpen(false)
    if (location.pathname !== '/') {
      resetChrome()
    }
  }, [location.pathname, resetChrome, setMenuOpen])

  useEffect(() => {
    if (!menuOpen) {
      if (wasMenuOpenRef.current) {
        wasMenuOpenRef.current = false
        burgerRef.current?.focus()
      }
      return
    }

    wasMenuOpenRef.current = true
    const prevBodyOverflow = document.body.style.overflow
    const prevHtmlOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'

    const getFocusableElements = () => {
      const container = menuRef.current
      if (!container) return []
      return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => !el.hasAttribute('disabled') && el.tabIndex !== -1,
      )
    }

    const focusables = getFocusableElements()
    if (focusables.length > 0) {
      focusables[0].focus()
    } else {
      menuRef.current?.focus()
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setMenuOpen(false)
        return
      }

      if (event.key !== 'Tab') return

      const container = menuRef.current
      if (!container) return

      const items = getFocusableElements()
      if (items.length === 0) {
        event.preventDefault()
        return
      }

      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement as HTMLElement | null

      if (event.shiftKey) {
        if (!active || active === first || !container.contains(active)) {
          event.preventDefault()
          last.focus()
        }
      } else if (!active || active === last || !container.contains(active)) {
        event.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevBodyOverflow
      document.documentElement.style.overflow = prevHtmlOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen, setMenuOpen])

  const handleLogoClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    setMenuOpen(false)
    if (isHome) {
      event.preventDefault()
      goToHomeScreen(0)
    }
  }

  const handleDiscussClick = () => {
    setMenuOpen(false)
    if (location.pathname === '/about') {
      const target = document.getElementById('contact')
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' })
        window.setTimeout(() => {
          const input = target.querySelector<HTMLInputElement>('input[name="name"]')
          input?.focus({ preventScroll: true })
        }, 320)
      }
      return
    }
    navigate('/about#contact', { state: { focusForm: true, ts: Date.now() } })
  }

  const headerClass = [
    'site-header',
    isHome ? 'site-header--home' : 'site-header--page',
    isHome ? (isDark ? 'site-header--dark' : 'site-header--light') : '',
    menuOpen ? 'site-header--menu-open' : '',
  ]
    .filter(Boolean)
    .join(' ')

  if (isPortalRoute) {
    return null
  }

  return (
    <>
      <a href="#main-content" className="skip-link">
        Перейти к основному контенту
      </a>

      <header className={headerClass}>
        <motion.div
          className="site-header-bar"
          style={
            menuOpen
              ? undefined
              : isHome
                ? { color: inkColor }
                : undefined
          }
        >
          <Link to="/" className="header-logo-link" onClick={handleLogoClick} aria-label="Suntra — на главную">
            <BrandLogo />
          </Link>

          <nav className="header-nav" aria-label="Основная навигация">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => (isActive ? 'header-nav-link active' : 'header-nav-link')}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="header-actions">
            <NavLink
              to="/portal"
              className={({ isActive }) =>
                isActive ? 'header-portal-link active' : 'header-portal-link'
              }
            >
              Кабинет
            </NavLink>

            <button type="button" className="header-cta" onClick={handleDiscussClick}>
              Обсудить задачу
              <span className="btn-arrow" aria-hidden="true">
                →
              </span>
            </button>

            <button
              ref={burgerRef}
              type="button"
              className={menuOpen ? 'header-burger open' : 'header-burger'}
              aria-label={menuOpen ? 'Закрыть меню' : 'Открыть меню'}
              aria-expanded={menuOpen}
              aria-controls="mobile-navigation"
              onClick={() => setMenuOpen(!menuOpen)}
            >
              <span />
              <span />
            </button>
          </div>
        </motion.div>
      </header>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            ref={menuRef}
            id="mobile-navigation"
            role="dialog"
            aria-modal="true"
            aria-label="Меню навигации"
            tabIndex={-1}
            className="mobile-menu noise-surface"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          >
            <nav className="mobile-menu-nav" aria-label="Мобильное меню">
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: 0.03, ease: [0.22, 1, 0.36, 1] }}
              >
                <Link
                  to="/"
                  className="mobile-menu-link"
                  onClick={(event) => {
                    setMenuOpen(false)
                    if (isHome) {
                      event.preventDefault()
                      goToHomeScreen(0)
                    }
                  }}
                >
                  <span>Главная</span>
                  <span className="mobile-menu-index">00</span>
                </Link>
              </motion.div>
              {NAV_ITEMS.map((item, idx) => (
                <motion.div
                  key={item.to}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, delay: 0.05 + idx * 0.035, ease: [0.22, 1, 0.36, 1] }}
                >
                  <Link
                    to={item.to}
                    className="mobile-menu-link"
                    onClick={() => setMenuOpen(false)}
                  >
                    <span>{item.label}</span>
                    <span className="mobile-menu-index">{item.index}</span>
                  </Link>
                </motion.div>
              ))}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.22,
                  delay: 0.05 + NAV_ITEMS.length * 0.035,
                  ease: [0.22, 1, 0.36, 1],
                }}
              >
                <Link
                  to="/portal"
                  className="mobile-menu-link"
                  onClick={() => setMenuOpen(false)}
                >
                  <span>Кабинет</span>
                  <span className="mobile-menu-index">05</span>
                </Link>
              </motion.div>
            </nav>

            <motion.div
              className="mobile-menu-footer"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
            >
              <button type="button" className="mobile-menu-cta" onClick={handleDiscussClick}>
                Обсудить задачу
                <span aria-hidden="true">→</span>
              </button>
              <div className="mobile-menu-contacts">
                <a href={SITE.contacts.telegramUrl} target="_blank" rel="noreferrer">
                  Telegram: {SITE.contacts.telegramHandle}
                </a>
                <a href={`mailto:${SITE.contacts.email}`}>{SITE.contacts.email}</a>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
