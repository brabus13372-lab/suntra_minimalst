import { Suspense, lazy } from 'react'
import { AnimatePresence, MotionConfig } from 'framer-motion'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { Header } from './components/layout/Header'
import { PageTransition } from './components/layout/PageTransition'
import { HomeChromeProvider } from './context/HomeChromeContext'
import { isPresetId } from './data/constructor'

const HomePage = lazy(() => import('./pages/HomePage').then((m) => ({ default: m.HomePage })))
const ConstructorPage = lazy(() =>
  import('./pages/ConstructorPage').then((m) => ({ default: m.ConstructorPage })),
)
const CasesPage = lazy(() => import('./pages/CasesPage').then((m) => ({ default: m.CasesPage })))
const CaseDetailPage = lazy(() => import('./pages/CaseDetailPage').then((m) => ({ default: m.CaseDetailPage })))
const ProcessSecurityPage = lazy(() =>
  import('./pages/ProcessSecurityPage').then((m) => ({ default: m.ProcessSecurityPage })),
)
const RoiPage = lazy(() => import('./pages/RoiPage').then((m) => ({ default: m.RoiPage })))
const AboutContactPage = lazy(() => import('./pages/AboutContactPage').then((m) => ({ default: m.AboutContactPage })))
const PrivacyPage = lazy(() => import('./pages/PrivacyPage').then((m) => ({ default: m.PrivacyPage })))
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
      <AnimatePresence mode="wait">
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
            path="/cases"
            element={
              <PageTransition title="Кейсы — Suntra">
                <CasesPage />
              </PageTransition>
            }
          />
          <Route
            path="/cases/:slug"
            element={
              <PageTransition>
                <CaseDetailPage />
              </PageTransition>
            }
          />
          <Route
            path="/process"
            element={
              <PageTransition title="Процесс и безопасность — Suntra">
                <ProcessSecurityPage />
              </PageTransition>
            }
          />
          <Route
            path="/roi"
            element={
              <PageTransition title="ROI-калькулятор — Suntra">
                <RoiPage />
              </PageTransition>
            }
          />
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
              <PageTransition title="Политика конфиденциальности — Suntra">
                <PrivacyPage />
              </PageTransition>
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
      </AnimatePresence>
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
