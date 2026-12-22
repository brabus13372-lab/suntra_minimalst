import { Component, Suspense, lazy, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { motion, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform } from 'framer-motion'
import { useLocation, useNavigate } from 'react-router-dom'
import { ConstructorPortal } from '../components/ConstructorPortal'
import { Hero } from '../components/Hero'
import { SectionRail } from '../components/home/SectionRail'
import { Footer } from '../components/layout/Footer'
import { useHomeChrome } from '../context/HomeChromeContext'
import { screenCover } from '../cover'

const LazySphereScene = lazy(() => import('../scene/Sphere').then((m) => ({ default: m.SphereScene })))

class SphereErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch() {
    // Graceful fallback when WebGL is unavailable or fails
  }

  render() {
    if (this.state.hasError) return null
    return this.props.children
  }
}

const MAX_SCREEN = 1
const SMOOTH_TIME = 0.28
const MAX_SPEED = 1.05
const WHEEL_SCALE = 1 / 420
const SNAP_THRESHOLD = 0.06
const WHEEL_IDLE_MS = 140
const INERTIA_SETTLE_MS = 180

type HomeLocationState = {
  screen?: number
} | null

function clamp(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, value))
}

function clamp01(value: number) {
  return clamp(value, 0, 1)
}

function ramp(value: number, start: number, end: number) {
  if (value <= start) return 0
  if (value >= end) return 1
  return (value - start) / (end - start)
}

function resolveTargetScreen(state: HomeLocationState, hash: string): number | null {
  if (typeof state?.screen === 'number') {
    return Math.round(clamp(state.screen, 0, MAX_SCREEN))
  }
  if (hash === '#constructor' || hash === '#agents') return 1
  return null
}

function smoothDamp(
  current: number,
  target: number,
  velocity: { current: number },
  smoothTime: number,
  maxSpeed: number,
  dt: number,
) {
  const safeSmoothTime = Math.max(0.0001, smoothTime)
  const omega = 2 / safeSmoothTime
  const x = omega * dt
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x)

  let change = current - target
  const maxChange = maxSpeed * safeSmoothTime
  change = clamp(change, -maxChange, maxChange)
  const clampedTarget = current - change

  const temp = (velocity.current + omega * change) * dt
  velocity.current = (velocity.current - omega * temp) * exp
  let next = clampedTarget + (change + temp) * exp

  if (target - current > 0 === next > target) {
    next = target
    velocity.current = 0
  }
  return next
}

function normalizeWheelDelta(event: WheelEvent) {
  if (event.deltaMode === 1) return event.deltaY * 32
  if (event.deltaMode === 2) return event.deltaY * (window.innerHeight || 800)
  return event.deltaY
}

function getIsNativeFlowViewport() {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(max-width: 860px), (max-height: 620px)').matches
}

export function HomePage() {
  const location = useLocation()
  const navigate = useNavigate()
  const prefersReducedMotion = useReducedMotion()
  const { darkProgress, setIsDark, resetChrome, menuOpen, registerGoToScreen } = useHomeChrome()

  const initialLocationState = location.state as HomeLocationState
  const initialScreenRef = useRef<number>(resolveTargetScreen(initialLocationState, location.hash) ?? 0)
  const isFirstLocationEffectRef = useRef(true)
  const menuOpenRef = useRef(menuOpen)
  menuOpenRef.current = menuOpen

  const [isNativeFlow, setIsNativeFlow] = useState<boolean>(getIsNativeFlowViewport)
  const phase1 = useMotionValue(clamp01(initialScreenRef.current))
  const phase2 = useMotionValue(0)
  const goToScreenRef = useRef<(index: number) => void>(() => {})

  const [activeScreen, setActiveScreen] = useState<number>(initialScreenRef.current)
  const [portalHovered, setPortalHovered] = useState(false)
  const [isDiving, setIsDiving] = useState(false)
  const isDivingRef = useRef(false)
  const diveTimerRef = useRef<number | null>(null)
  const lastDarkRef = useRef(false)
  isDivingRef.current = isDiving

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 860px), (max-height: 620px)')
    const onChange = () => setIsNativeFlow(mq.matches)
    onChange()
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    return () => {
      if (diveTimerRef.current !== null) {
        window.clearTimeout(diveTimerRef.current)
        diveTimerRef.current = null
      }
    }
  }, [])

  const handleDiscuss = useCallback(() => {
    resetChrome()
    navigate('/about#contact', { state: { focusForm: true, ts: Date.now() } })
  }, [navigate, resetChrome])

  const handleEnterConstructor = useCallback(() => {
    if (isDivingRef.current) return
    if (isNativeFlow) {
      resetChrome()
      navigate('/constructor')
      return
    }
    setIsDiving(true)
    setPortalHovered(true)

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const delayMs = reduced ? 100 : 420
    diveTimerRef.current = window.setTimeout(() => {
      diveTimerRef.current = null
      resetChrome()
      navigate('/constructor', { state: { fromSphereDive: true } })
    }, delayMs)
  }, [isNativeFlow, navigate, resetChrome])

  // Lock viewport only on desktop stage mode; use natural document scroll on mobile/short viewports
  useEffect(() => {
    if (isNativeFlow) {
      document.documentElement.classList.remove('home-locked')
      resetChrome()
      registerGoToScreen((index: number) => {
        if (index === 0) {
          window.scrollTo({ top: 0, behavior: 'smooth' })
        } else {
          document.getElementById('home-portal')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }
      })
      return () => {
        registerGoToScreen(null)
      }
    }

    document.documentElement.classList.add('home-locked')
    return () => {
      document.documentElement.classList.remove('home-locked')
      resetChrome()
      registerGoToScreen(null)
    }
  }, [isNativeFlow, registerGoToScreen, resetChrome])

  // Update header chrome polarity smoothly on mobile native flow based on scroll position
  useEffect(() => {
    if (!isNativeFlow) return
    const syncNativeChrome = () => {
      const portalEl = document.getElementById('home-portal')
      if (!portalEl) return
      const rect = portalEl.getBoundingClientRect()
      const onDark = rect.top <= 48 && rect.bottom > 48
      darkProgress.set(onDark ? 1 : 0)
      if (lastDarkRef.current !== onDark) {
        lastDarkRef.current = onDark
        setIsDark(onDark)
      }
    }
    syncNativeChrome()
    window.addEventListener('scroll', syncNativeChrome, { passive: true })
    window.addEventListener('resize', syncNativeChrome, { passive: true })
    return () => {
      window.removeEventListener('scroll', syncNativeChrome)
      window.removeEventListener('resize', syncNativeChrome)
    }
  }, [darkProgress, isNativeFlow, setIsDark])

  useEffect(() => {
    if (isNativeFlow) return

    const initialScreen = initialScreenRef.current
    let current = initialScreen
    let target = initialScreen
    let anchor = initialScreen
    const velocity = { current: 0 }

    let lastWheelAt = 0
    let lastAbsDelta = 0
    let snapTimer: number | null = null
    let lastFrameTime = performance.now()
    let rafId = 0
    let reportedScreen = initialScreen

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    let reducedMotion = motionQuery.matches

    const applyProgress = (value: number) => {
      phase1.set(clamp01(value))
      phase2.set(0)
      const rounded = Math.round(clamp(value, 0, MAX_SCREEN))
      if (rounded !== reportedScreen) {
        reportedScreen = rounded
        setActiveScreen(rounded)
      }
    }

    const clearSnapTimer = () => {
      if (snapTimer !== null) {
        window.clearTimeout(snapTimer)
        snapTimer = null
      }
    }

    const stopRaf = () => {
      if (rafId !== 0) {
        cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    const needsTick = () => {
      const roundedTarget = Math.round(target)
      return current !== target || velocity.current !== 0 || anchor !== roundedTarget
    }

    const tick = (now: number) => {
      rafId = 0
      if (document.hidden) return

      const dt = clamp((now - lastFrameTime) / 1000, 0.001, 0.05)
      lastFrameTime = now

      if (reducedMotion) {
        current = target
        velocity.current = 0
        applyProgress(current)
      } else if (Math.abs(target - current) > 0.0003 || Math.abs(velocity.current) > 0.0005) {
        current = smoothDamp(current, target, velocity, SMOOTH_TIME, MAX_SPEED, dt)
        if (Math.abs(target - current) < 0.0004 && Math.abs(velocity.current) < 0.002) {
          current = target
          velocity.current = 0
        }
        applyProgress(current)
      } else if (current !== target || velocity.current !== 0) {
        current = target
        velocity.current = 0
        applyProgress(current)
      }

      const roundedTarget = Math.round(target)
      if (
        anchor !== roundedTarget &&
        Math.abs(target - roundedTarget) < 0.001 &&
        Math.abs(current - roundedTarget) < 0.015 &&
        (reducedMotion || now - lastWheelAt >= INERTIA_SETTLE_MS)
      ) {
        anchor = roundedTarget
      }

      if (current === target && velocity.current === 0 && anchor === roundedTarget) {
        return
      }

      rafId = requestAnimationFrame(tick)
    }

    const startRaf = () => {
      if (document.hidden || rafId !== 0) return
      if (!needsTick()) return
      lastFrameTime = performance.now()
      rafId = requestAnimationFrame(tick)
    }

    const snapTarget = () => {
      const diff = target - anchor
      if (diff >= SNAP_THRESHOLD) {
        target = Math.min(MAX_SCREEN, anchor + 1)
      } else if (diff <= -SNAP_THRESHOLD) {
        target = Math.max(0, anchor - 1)
      } else {
        target = anchor
      }

      if (reducedMotion) {
        current = target
        anchor = Math.round(target)
        velocity.current = 0
        applyProgress(current)
        stopRaf()
        return
      }

      startRaf()
    }

    const scheduleSnap = () => {
      clearSnapTimer()
      snapTimer = window.setTimeout(() => {
        snapTimer = null
        snapTarget()
      }, WHEEL_IDLE_MS)
    }

    const goToScreen = (nextIndex: number) => {
      clearSnapTimer()
      const clamped = Math.round(clamp(nextIndex, 0, MAX_SCREEN))
      target = clamped
      anchor = clamped

      if (reducedMotion) {
        current = target
        velocity.current = 0
        applyProgress(current)
        stopRaf()
        return
      }

      startRaf()
    }

    const onMotionChange = () => {
      reducedMotion = motionQuery.matches
      if (reducedMotion && needsTick()) {
        current = target
        anchor = Math.round(target)
        velocity.current = 0
        applyProgress(current)
        stopRaf()
      }
    }

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopRaf()
      } else {
        startRaf()
      }
    }

    goToScreenRef.current = goToScreen
    registerGoToScreen(goToScreen)
    applyProgress(initialScreen)

    const onWheel = (event: WheelEvent) => {
      if (menuOpenRef.current || isDivingRef.current) return
      if (event.ctrlKey) return
      const deltaY = normalizeWheelDelta(event)
      if (Math.abs(deltaY) <= Math.abs(event.deltaX) && Math.abs(deltaY) < 4) return
      if (deltaY === 0) return

      if (event.cancelable) event.preventDefault()

      const now = performance.now()
      const absDelta = Math.abs(deltaY)
      const gap = now - lastWheelAt
      const roundedTarget = Math.round(target)
      const arrivedAtTarget = Math.abs(target - roundedTarget) < 0.001 && Math.abs(current - roundedTarget) < 0.02
      const isFreshImpulse = absDelta >= 40 && absDelta > lastAbsDelta * 1.8

      if (anchor !== roundedTarget && arrivedAtTarget && (gap >= INERTIA_SETTLE_MS || isFreshImpulse)) {
        anchor = roundedTarget
      }

      const isInertiaTail = gap < INERTIA_SETTLE_MS && absDelta <= Math.max(24, lastAbsDelta * 1.6)
      lastWheelAt = now
      lastAbsDelta = absDelta

      if (anchor !== roundedTarget && arrivedAtTarget && isInertiaTail) {
        return
      }

      const minTarget = Math.max(0, anchor - 1)
      const maxTarget = Math.min(MAX_SCREEN, anchor + 1)
      target = clamp(target + deltaY * WHEEL_SCALE, minTarget, maxTarget)
      startRaf()
      scheduleSnap()
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (menuOpenRef.current || isDivingRef.current) return
      const rawTarget = event.target
      const el =
        rawTarget instanceof HTMLElement
          ? rawTarget
          : rawTarget instanceof Node
            ? rawTarget.parentElement
            : null
      if (
        el &&
        (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)
      ) {
        return
      }

      if (
        event.key === ' ' &&
        el?.closest('button, a, summary, [role="button"], [role="link"], [role="tab"], [role="radio"]')
      ) {
        return
      }

      const base = Math.round(target)
      let next: number | null = null
      if (event.key === 'ArrowDown' || event.key === 'PageDown' || (event.key === ' ' && !event.shiftKey)) {
        next = base + 1
      } else if (event.key === 'ArrowUp' || event.key === 'PageUp' || (event.key === ' ' && event.shiftKey)) {
        next = base - 1
      } else if (event.key === 'Home') {
        next = 0
      } else if (event.key === 'End') {
        next = MAX_SCREEN
      }

      if (next === null) return
      event.preventDefault()
      goToScreen(next)
    }

    motionQuery.addEventListener('change', onMotionChange)
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('keydown', onKeyDown)

    return () => {
      stopRaf()
      clearSnapTimer()
      motionQuery.removeEventListener('change', onMotionChange)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [isNativeFlow, phase1, phase2, registerGoToScreen])

  // Handle hash / state navigation to Screen 2
  useEffect(() => {
    const state = location.state as HomeLocationState
    if (isFirstLocationEffectRef.current) {
      isFirstLocationEffectRef.current = false
      return
    }

    const nextScreen = resolveTargetScreen(state, location.hash)
    if (nextScreen !== null) {
      if (isNativeFlow) {
        if (nextScreen === 1) {
          document.getElementById('home-portal')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' })
        }
      } else {
        goToScreenRef.current(nextScreen)
      }
    }
  }, [isNativeFlow, location.hash, location.state])

  const scrollToScreen = (index: number) => {
    if (isDivingRef.current) return
    if (isNativeFlow) {
      if (index === 0) {
        window.scrollTo({ top: 0, behavior: 'smooth' })
      } else {
        document.getElementById('home-portal')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
      return
    }
    goToScreenRef.current(index)
  }

  const cover1 = useTransform(phase1, screenCover)
  const curtainY = useTransform(cover1, [0, 1], ['100%', '0%'])

  // Fade Hero cleanly before the rising black curtain passes over dark KPI typography
  const heroColor = useTransform(phase1, [0, 0.25], ['#000000', '#000000'])
  const heroOpacity = useTransform(phase1, [0, 0.22, 0.4], [1, 0.35, 0])

  const portalOpacity = useTransform(phase1, (first) => ramp(first, 0.7, 0.95))
  const portalY = useTransform(phase1, (first) => (1 - ramp(first, 0.68, 1)) * 24)
  const portalPointer = useTransform(phase1, (first): 'auto' | 'none' => (first > 0.85 ? 'auto' : 'none'))

  // Synchronize Header and SectionRail ink polarity with rising curtain (deferred out of render)
  const chromeDark = useTransform(cover1, (first) => ramp(first, 0.84, 0.96))

  useEffect(() => {
    if (isNativeFlow) return
    const initialDarkVal = chromeDark.get()
    darkProgress.set(initialDarkVal)
    const nextDark = initialDarkVal > 0.5
    lastDarkRef.current = nextDark
    setIsDark(nextDark)
  }, [chromeDark, darkProgress, isNativeFlow, setIsDark])

  useMotionValueEvent(chromeDark, 'change', (value) => {
    if (isNativeFlow) return
    darkProgress.set(value)
    const nextDark = value > 0.5
    if (lastDarkRef.current !== nextDark) {
      lastDarkRef.current = nextDark
      queueMicrotask(() => setIsDark(nextDark))
    }
  })

  if (isNativeFlow) {
    const ease = [0.22, 1, 0.36, 1] as const
    const reveal = (delay = 0) =>
      prefersReducedMotion
        ? {}
        : {
            initial: { opacity: 0, y: 12 },
            animate: { opacity: 1, y: 0 },
            transition: { duration: 0.36, delay, ease },
          }

    return (
      <div className="home-native">
        <main id="main-content">
          <section className="home-native-hero" aria-label="Введение">
            <div className="home-native-sphere" aria-hidden="true">
              <SphereErrorBoundary>
                <Suspense fallback={null}>
                  <LazySphereScene
                    phase1={phase1}
                    phase2={phase2}
                    portalHovered={false}
                    portalDive={false}
                  />
                </Suspense>
              </SphereErrorBoundary>
            </div>
            <div className="home-native-hero-inner">
              <motion.p className="hero-eyebrow" {...reveal(0)}>
                <span className="hero-eyebrow-dot" aria-hidden="true" />
                ИИ-агенты для бизнеса
              </motion.p>
              <motion.h1 {...reveal(0.05)}>
                Автономные ИИ-агенты для вашего бизнеса.
                <span>Suntra берёт рутину на себя.</span>
              </motion.h1>
              <motion.p className="hero-lead" {...reveal(0.1)}>
                Проектируем и внедряем агентов под ваши процессы: они ведут переписку, звонки, встречи, документы, CRM и
                отчётность — без расширения штата и потери качества.
              </motion.p>
              <motion.div className="hero-actions" {...reveal(0.15)}>
                <motion.button
                  type="button"
                  className="hero-btn-primary"
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                  onClick={handleDiscuss}
                >
                  Обсудить задачу
                  <span className="btn-arrow" aria-hidden="true">
                    →
                  </span>
                </motion.button>
                <motion.button
                  type="button"
                  className="hero-btn-secondary"
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                  onClick={() => scrollToScreen(1)}
                >
                  Конструктор
                </motion.button>
              </motion.div>
              <motion.div className="hero-metrics" aria-label="Ключевые показатели" {...reveal(0.2)}>
                <div className="hero-metric">
                  <span className="hero-metric-value">24/7</span>
                  <span className="hero-metric-label">без выходных и очередей</span>
                </div>
                <div className="hero-metric">
                  <span className="hero-metric-value">&lt; 5 сек</span>
                  <span className="hero-metric-label">среднее время ответа</span>
                </div>
                <div className="hero-metric">
                  <span className="hero-metric-value">100%</span>
                  <span className="hero-metric-label">под ваши регламенты</span>
                </div>
              </motion.div>
            </div>
          </section>

          <section id="home-portal" className="home-native-portal noise-surface" aria-label="Конструктор агента">
            <motion.div
              className="portal-inner portal-inner--native"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.42, ease }}
            >
              <p className="portal-eyebrow mono">02 · ИНТЕРАКТИВНЫЙ КОНСТРУКТОР</p>
              <h2 className="portal-title">Соберите архитектуру своего агента</h2>
              <p className="portal-sub">
                Каналы, база знаний, API-коннекторы, guardrails и живой тест-драйв в единой схеме.
              </p>
              <div className="portal-cta-wrap">
                <span className="portal-orbit" aria-hidden="true" />
                <motion.button
                  type="button"
                  className="portal-btn"
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                  onClick={handleEnterConstructor}
                >
                  <span className="portal-btn-label">Конструктор агента</span>
                  <span className="portal-btn-arrow btn-arrow" aria-hidden="true">
                    →
                  </span>
                </motion.button>
              </div>
            </motion.div>
          </section>
        </main>
        <Footer />
      </div>
    )
  }

  return (
    <>
      <main id="main-content" className="scroll-space">
        <div className="stage">
          <div className="white" />
          <motion.div className="curtain noise-surface" style={{ y: curtainY }} />

          <Hero
            color={heroColor}
            opacity={heroOpacity}
            inactive={activeScreen !== 0}
            onDiscuss={handleDiscuss}
            onNextScreen={() => scrollToScreen(1)}
          />

          <ConstructorPortal
            opacity={portalOpacity}
            y={portalY}
            pointerEvents={portalPointer}
            inactive={activeScreen !== 1}
            isDiving={isDiving}
            onHoverChange={setPortalHovered}
            onEnter={handleEnterConstructor}
          />
        </div>
      </main>

      <SphereErrorBoundary>
        <Suspense fallback={null}>
          <LazySphereScene
            phase1={phase1}
            phase2={phase2}
            portalHovered={activeScreen === 1 && portalHovered}
            portalDive={isDiving}
          />
        </Suspense>
      </SphereErrorBoundary>

      {isDiving && (
        <motion.div
          className="portal-dive-veil"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.22, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
          aria-hidden="true"
        />
      )}

      {!isDiving && (
        <SectionRail activeScreen={activeScreen} darkProgress={chromeDark} onSelect={scrollToScreen} />
      )}
    </>
  )
}
