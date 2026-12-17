import { Suspense, lazy } from 'react'
import { MotionConfig } from 'framer-motion'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { Header } from './components/layout/Header'
import { PageTransition } from './components/layout/PageTransition'
import { ProtectedRoute } from './components/portal/ProtectedRoute'
import { HomeChromeProvider } from './context/HomeChromeContext'
import { isPresetId } from './data/constructor'

const HomePage = lazy(() => import('./pages/HomePage').then((m) => ({ default: m.HomePage })))
const ConstructorPage = lazy(() =>
  import('./pages/ConstructorPage').then((m) => ({ default: m.ConstructorPage })),
)
const ProcessSecurityPage = lazy(() =>
  import('./pages/ProcessSecurityPage').then((m) => ({ default: m.ProcessSecurityPage })),
)
const AuditLabPage = lazy(() => import('./pages/AuditLabPage').then((m) => ({ default: m.AuditLabPage })))
const AboutContactPage = lazy(() => import('./pages/AboutContactPage').then((m) => ({ default: m.AboutContactPage })))
const PrivacyPage = lazy(() => import('./pages/PrivacyPage').then((m) => ({ default: m.PrivacyPage })))
const ConsentPage = lazy(() => import('./pages/ConsentPage').then((m) => ({ default: m.ConsentPage })))
const PortalLoginPage = lazy(() =>
  import('./pages/PortalLoginPage').then((m) => ({ default: m.PortalLoginPage })),
)
const PortalPage = lazy(() => import('./pages/PortalPage').then((m) => ({ default: m.PortalPage })))
const OpsPage = lazy(() => import('./pages/OpsPage').then((m) => ({ default: m.OpsPage })))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })))

function AgentPresetRedirect() {
  const { id } = useParams()
  const target = isPresetId(id) ? `/constructor?preset=${encodeURIComponent(id)}` : '/constructor'
  return <Navigate to={target} replace />
}

function AnimatedRoutes() {
  const location = useLocation()

  return (
    <Suspense fallback={<div className="route-fallback" aria-busy="true" />}>
      <Routes location={location} key={location.pathname}>
          <Route
            path="/"
            element={
              <PageTransition title="Suntra — Автоматизация бизнеса с ИИ-агентами">
                <HomePage />
              </PageTransition>
            }
          />
          <Route
            path="/constructor"
            element={
              <PageTransition title="Конструктор агента — Suntra">
                <ConstructorPage />
              </PageTransition>
            }
          />
          <Route path="/agents" element={<Navigate to="/constructor" replace />} />
          <Route path="/agents/:id" element={<AgentPresetRedirect />} />
          <Route
            path="/process"
            element={
              <PageTransition title="Процесс и безопасность — Suntra">
                <ProcessSecurityPage />
              </PageTransition>
            }
          />
          <Route
            path="/audit"
            element={
              <PageTransition title="Диагностика контура и контроль — Suntra">
                <AuditLabPage />
              </PageTransition>
            }
          />
          <Route path="/roi" element={<Navigate to="/audit" replace />} />
          <Route
            path="/about"
            element={
              <PageTransition title="О компании и контакты — Suntra">
                <AboutContactPage />
              </PageTransition>
            }
          />
          <Route
            path="/privacy"
            element={
              <PageTransition title="Политика обработки персональных данных — Suntra">
                <PrivacyPage />
              </PageTransition>
            }
          />
          <Route
            path="/consent"
            element={
              <PageTransition title="Согласие на обработку персональных данных — Suntra">
                <ConsentPage />
              </PageTransition>
            }
          />
          <Route
            path="/portal/login"
            element={
              <PageTransition title="Вход в кабинет — Suntra">
                <PortalLoginPage />
              </PageTransition>
            }
          />
          <Route
            path="/portal"
            element={
              <ProtectedRoute>
                <PageTransition title="Личный кабинет — Suntra">
                  <PortalPage />
                </PageTransition>
              </ProtectedRoute>
            }
          />
          <Route path="/portal/*" element={<Navigate to="/portal" replace />} />
          <Route
            path="/ops"
            element={
              <ProtectedRoute>
                <PageTransition title="Suntra Ops — Управление сборками">
                  <OpsPage />
                </PageTransition>
              </ProtectedRoute>
            }
          />
          <Route
            path="*"
            element={
              <PageTransition title="404 — Страница не найдена · Suntra">
                <NotFoundPage />
              </PageTransition>
            }
          />
        </Routes>
    </Suspense>
  )
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <HomeChromeProvider>
          <Header />
          <AnimatedRoutes />
        </HomeChromeProvider>
      </BrowserRouter>
    </MotionConfig>
  )
}
