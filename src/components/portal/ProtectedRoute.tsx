import { useEffect, useState, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { getPortalSession } from '../../services/portalApi'
import type { PortalSession } from '../../types/portal'

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const location = useLocation()
  const [loading, setLoading] = useState(true)
  const [session, setSession] = useState<PortalSession | null>(null)

  useEffect(() => {
    let mounted = true
    void getPortalSession()
      .then((nextSession) => {
        if (mounted) {
          setSession(nextSession)
        }
      })
      .finally(() => {
        if (mounted) {
          setLoading(false)
        }
      })

    return () => {
      mounted = false
    }
  }, [])

  if (loading) {
    return (
      <div className="cab-fullscreen-loading">
        <span className="mono">Проверка доступа...</span>
      </div>
    )
  }

  if (!session?.authenticated) {
    return (
      <Navigate
        to="/portal/login"
        replace
        state={{ from: location.pathname }}
      />
    )
  }

  return <>{children}</>
}
