import { useEffect, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { PageShell } from '../components/layout/PageShell'
import { DEMO_CREDENTIALS, PORTAL_PROFILE_LIST } from '../data/portal'
import {
  getPortalSession,
  loginDemoPortal,
  loginPortal,
} from '../services/portalApi'
import type { PortalProfileId } from '../types/portal'

export function PortalLoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const fromState = (location.state as { from?: unknown } | null)?.from
  const redirectTarget =
    typeof fromState === 'string' && fromState.startsWith('/portal')
      ? fromState
      : '/portal'

  const showDemoSwitcher =
    (import.meta.env as Record<string, string | undefined>)
      .VITE_PORTAL_DEMO_SWITCHER !== 'false'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let mounted = true
    void getPortalSession().then((session) => {
      if (mounted && session?.authenticated) {
        navigate('/portal', { replace: true })
      }
    })
    return () => {
      mounted = false
    }
  }, [navigate])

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

  async function handleDemoLogin(profileId: PortalProfileId) {
    if (submitting) return

    setSubmitting(true)
    setError(null)
    try {
      await loginDemoPortal(profileId)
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
    <PageShell>
      <section className="cab-login-page" aria-label="Вход в личный кабинет">
        <div className="cab-login-card">
          <div className="cab-login-eyebrow mono">
            SUNTRA · КЛИЕНТСКИЙ КОНТУР
          </div>
          <h1 className="cab-login-title">Личный кабинет</h1>
          <p className="cab-login-sub">
            Контроль сборки, диалогов и правил безопасности агента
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
              <p className="cab-login-error" role="alert">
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

          {showDemoSwitcher && (
            <>
              <div className="cab-login-divider" />
              <div className="cab-demo-actions">
                <button
                  type="button"
                  className="cab-btn-ghost"
                  disabled={submitting}
                  onClick={() => void handleDemoLogin('sales-b2b')}
                >
                  Открыть демо-кабинет →
                </button>
                {PORTAL_PROFILE_LIST.map((profile) => (
                  <button
                    key={profile.id}
                    type="button"
                    className="cab-btn-ghost cab-btn-sm"
                    disabled={submitting}
                    onClick={() => void handleDemoLogin(profile.id)}
                  >
                    {profile.shortLabel}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </section>
    </PageShell>
  )
}
