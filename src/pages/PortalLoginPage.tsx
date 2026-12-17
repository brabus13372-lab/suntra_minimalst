import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { BrandLogo } from '../components/layout/BrandLogo'
import { DEMO_CREDENTIALS } from '../data/portal'
import {
  acceptPortalInvite,
  getPortalSession,
  loginDemoPortal,
  loginPortal,
} from '../services/portalApi'

export function PortalLoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const inviteToken = searchParams.get('invite')?.trim() || ''

  const fromState = (location.state as { from?: unknown } | null)?.from
  const redirectTarget =
    typeof fromState === 'string' &&
    (fromState.startsWith('/portal') || fromState === '/ops')
      ? fromState
      : '/portal'

  const showDemoSwitcher =
    (import.meta.env as Record<string, string | undefined>)
      .VITE_PORTAL_DEMO_SWITCHER !== 'false'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [inviteName, setInviteName] = useState('')
  const [invitePassword, setInvitePassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (inviteToken) return
    let mounted = true
    void getPortalSession().then((session) => {
      if (mounted && session?.authenticated) {
        navigate('/portal', { replace: true })
      }
    })
    return () => {
      mounted = false
    }
  }, [inviteToken, navigate])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return

    setSubmitting(true)
    setError(null)
    try {
      await loginPortal(email, password)
      navigate(redirectTarget, { replace: true })
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось выполнить вход в кабинет',
      )
    } finally {
      setSubmitting(false)
    }
  }

  async function handleInviteSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting || !inviteToken) return

    if (invitePassword.length < 8) {
      setError('Пароль должен содержать не менее 8 символов')
      return
    }

    setSubmitting(true)
    setError(null)
    try {
      await acceptPortalInvite(
        inviteToken,
        invitePassword,
        inviteName.trim() || undefined,
      )
      navigate('/portal', { replace: true })
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось активировать приглашение',
      )
    } finally {
      setSubmitting(false)
    }
  }

  function handleSwitchToStandardLogin() {
    setError(null)
    setSearchParams({}, { replace: true })
  }

  async function handleDemoLogin() {
    if (submitting) return

    setSubmitting(true)
    setError(null)
    try {
      await loginDemoPortal('sales-b2b')
      navigate(redirectTarget, { replace: true })
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось открыть демо-кабинет',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="cab-login-shell">
      <header className="cab-login-header">
        <Link
          to="/"
          className="cab-brand-link"
          aria-label="Suntra — перейти на сайт"
        >
          <BrandLogo />
        </Link>
        <Link to="/" className="cab-header-link">
          ← На сайт
        </Link>
      </header>

      <main className="cab-login-main" aria-label="Вход в личный кабинет">
        <div className="cab-login-card">
          <div className="cab-login-eyebrow mono">Личный кабинет</div>

          {inviteToken ? (
            <>
              <h1 className="cab-login-title">Активация доступа</h1>
              <p className="cab-login-sub">
                Укажите имя и задайте пароль для входа в кабинет
              </p>

              <form
                className="cab-form"
                onSubmit={(e) => void handleInviteSubmit(e)}
              >
                <div className="cab-field">
                  <label className="cab-label" htmlFor="portal-invite-name">
                    Имя и фамилия
                  </label>
                  <input
                    id="portal-invite-name"
                    type="text"
                    className="cab-input"
                    autoComplete="name"
                    placeholder="Иван Петров"
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    disabled={submitting}
                  />
                </div>

                <div className="cab-field">
                  <label
                    className="cab-label"
                    htmlFor="portal-invite-password"
                  >
                    Новый пароль (от 8 символов)
                  </label>
                  <input
                    id="portal-invite-password"
                    type="password"
                    className="cab-input"
                    autoComplete="new-password"
                    minLength={8}
                    placeholder="••••••••"
                    value={invitePassword}
                    onChange={(e) => setInvitePassword(e.target.value)}
                    disabled={submitting}
                  />
                </div>

                {error && (
                  <p className="cab-alert" role="alert">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  className="cab-btn-primary"
                  disabled={submitting}
                >
                  Активировать доступ →
                </button>

                <button
                  type="button"
                  className="cab-btn-ghost cab-btn-sm"
                  disabled={submitting}
                  onClick={handleSwitchToStandardLogin}
                >
                  Войти по email и паролю
                </button>
              </form>
            </>
          ) : (
            <>
              <h1 className="cab-login-title">Вход</h1>
              <p className="cab-login-sub">
                Контроль работы агента и согласование диалогов
              </p>

              <form className="cab-form" onSubmit={(e) => void handleSubmit(e)}>
                <div className="cab-field">
                  <label className="cab-label" htmlFor="portal-email">
                    Email
                  </label>
                  <input
                    id="portal-email"
                    type="email"
                    className="cab-input"
                    autoComplete="email"
                    placeholder={DEMO_CREDENTIALS.email}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={submitting}
                  />
                </div>

                <div className="cab-field">
                  <label className="cab-label" htmlFor="portal-password">
                    Пароль
                  </label>
                  <input
                    id="portal-password"
                    type="password"
                    className="cab-input"
                    autoComplete="current-password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={submitting}
                  />
                </div>

                {error && (
                  <p className="cab-alert" role="alert">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  className="cab-btn-primary"
                  disabled={submitting}
                >
                  Войти →
                </button>
              </form>

              <p className="cab-login-note">Доступ выдаётся по договору</p>
            </>
          )}

          {showDemoSwitcher && !inviteToken && (
            <>
              <div className="cab-login-divider" />
              <button
                type="button"
                className="cab-btn-ghost cab-btn-full"
                disabled={submitting}
                onClick={() => void handleDemoLogin()}
              >
                Посмотреть демо →
              </button>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
