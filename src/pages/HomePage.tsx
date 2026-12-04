import { Component, Suspense, lazy, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { motion, useMotionValue, useMotionValueEvent, useTransform } from 'framer-motion'
import { useLocation, useNavigate } from 'react-router-dom'
import { ConstructorPortal } from '../components/ConstructorPortal'
import { Hero } from '../components/Hero'
import { Process } from '../components/Process'
import { SectionRail } from '../components/home/SectionRail'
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

const MAX_SCREEN = 2
const SMOOTH_TIME = 0.3
const MAX_SPEED = 0.98
const WHEEL_SCALE = 1 / 460
const SNAP_THRESHOLD = 0.06
const WHEEL_IDLE_MS = 140
const INERTIA_SETTLE_MS = 180
const INNER_EDGE_PAUSE_MS = 240

type HomeLocationState = {
  screen?: number
  agent?: string
  note?: string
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
  if (hash === '#process') return 2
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

function findScrollableParent(target: EventTarget | null, deltaY: number): HTMLElement | null {
  let node = target instanceof HTMLElement ? target : target instanceof Node ? target.parentElement : null
  while (node && node !== document.body && node !== document.documentElement) {
    const overflowY = getComputedStyle(node).overflowY
    if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight + 2) {
      const atTop = node.scrollTop <= 1
      const atBottom = node.scrollTop + node.clientHeight >= node.scrollHeight - 2
      if ((deltaY < 0 && !atTop) || (deltaY > 0 && !atBottom)) {
        return node
      }
      return null
    }
    node = node.parentElement
  }
  return null
}

function normalizeWheelDelta(event: WheelEvent) {
  if (event.deltaMode === 1) return event.deltaY * 32
  if (event.deltaMode === 2) return event.deltaY * (window.innerHeight || 800)
  return event.deltaY
}

export function HomePage() {
  const location = useLocation()
  const navigate = useNavigate()
  const { darkProgress, setIsDark, menuOpen, registerGoToScreen } = useHomeChrome()

  const initialLocationState = location.state as HomeLocationState
  const initialScreenRef = useRef<number>(resolveTargetScreen(initialLocationState, location.hash) ?? 0)
  const isFirstLocationEffectRef = useRef(true)
  const menuOpenRef = useRef(menuOpen)
  menuOpenRef.current = menuOpen

  const phase1 = useMotionValue(clamp01(initialScreenRef.current))
  const phase2 = useMotionValue(clamp01(initialScreenRef.current - 1))
  const goToScreenRef = useRef<(index: number) => void>(() => {})

  const [activeScreen, setActiveScreen] = useState<number>(initialScreenRef.current)
  const [selectedAgent, setSelectedAgent] = useState<string | null>(initialLocationState?.agent ?? null)
  const [initialNote, setInitialNote] = useState<string | null>(initialLocationState?.note ?? null)
  const [portalHovered, setPortalHovered] = useState(false)
  const [isDiving, setIsDiving] = useState(false)
  const isDivingRef = useRef(false)
  const diveTimerRef = useRef<number | null>(null)
  isDivingRef.current = isDiving

  useEffect(() => {
    return () => {
      if (diveTimerRef.current !== null) {
        window.clearTimeout(diveTimerRef.current)
        diveTimerRef.current = null
      }
    }
  }, [])

  const handleEnterConstructor = useCallback(() => {
    if (isDivingRef.current) return
    setIsDiving(true)
    setPortalHovered(true)

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const delayMs = reduced ? 130 : 690
    diveTimerRef.current = window.setTimeout(() => {
      diveTimerRef.current = null
      navigate('/constructor', { state: { fromSphereDive: true } })
    }, delayMs)
  }, [navigate])

  useEffect(() => {
    document.documentElement.classList.add('home-locked')
    return () => {
      document.documentElement.classList.remove('home-locked')
      darkProgress.set(0)
      setIsDark(false)
      registerGoToScreen(null)
    }
  }, [darkProgress, registerGoToScreen, setIsDark])

  useEffect(() => {
    const initialScreen = initialScreenRef.current
    let current = initialScreen
    let target = initialScreen
    let anchor = initialScreen
    const velocity = { current: 0 }

    let lastWheelAt = 0
    let lastAbsDelta = 0
    let lastInnerScrollAt = 0
    let snapTimer: number | null = null
    let lastFrameTime = performance.now()
    let rafId = 0
    let reportedScreen = initialScreen

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    let reducedMotion = motionQuery.matches

    const applyProgress = (value: number) => {
      phase1.set(clamp01(value))
      phase2.set(clamp01(value - 1))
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

      const now = performance.now()
      const absDelta = Math.abs(deltaY)

      if (Math.abs(current - Math.round(current)) < 0.02 && findScrollableParent(event.target, deltaY)) {
        lastInnerScrollAt = now
        lastWheelAt = now
        lastAbsDelta = absDelta
        return
      }

      if (event.cancelable) event.preventDefault()

      if (now - lastInnerScrollAt < INNER_EDGE_PAUSE_MS) {
        lastWheelAt = now
        lastAbsDelta = absDelta
        return
      }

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

    let touchStartY = 0
    let touchStartX = 0
    let touchStartTarget = 0
    let touchInnerScroll = false
    let touchActive = false

    const onTouchStart = (event: TouchEvent) => {
      if (menuOpenRef.current || isDivingRef.current) return
      if (event.touches.length !== 1) return
      clearSnapTimer()
      touchStartY = event.touches[0].clientY
      touchStartX = event.touches[0].clientX
      touchStartTarget = target
      touchInnerScroll = false
      touchActive = true
    }

    const onTouchMove = (event: TouchEvent) => {
      if (menuOpenRef.current) return
      if (!touchActive || event.touches.length !== 1) return
      const dy = touchStartY - event.touches[0].clientY
      const dx = touchStartX - event.touches[0].clientX
      if (Math.abs(dy) <= Math.abs(dx)) return

      if (Math.abs(current - Math.round(current)) < 0.02 && findScrollableParent(event.target, dy)) {
        touchInnerScroll = true
        lastInnerScrollAt = performance.now()
        return
      }

      if (touchInnerScroll) return
      if (event.cancelable) event.preventDefault()

      if (performance.now() - lastInnerScrollAt < INNER_EDGE_PAUSE_MS) return

      const viewport = window.innerHeight || 700
      const minTarget = Math.max(0, anchor - 1)
      const maxTarget = Math.min(MAX_SCREEN, anchor + 1)
      target = clamp(touchStartTarget + dy / (viewport * 0.72), minTarget, maxTarget)
      startRaf()
    }

    const onTouchEnd = () => {
      if (menuOpenRef.current) return
      if (!touchActive) return
      touchActive = false
      if (touchInnerScroll) {
        touchInnerScroll = false
        return
      }
      snapTarget()
    }

    const onTouchCancel = () => {
      if (menuOpenRef.current) return
      if (!touchActive) return
      touchActive = false
      touchInnerScroll = false
      snapTarget()
    }

    const onWindowBlur = () => {
      const hadTouch = touchActive
      touchActive = false
      touchInnerScroll = false
      if (!menuOpenRef.current && (hadTouch || snapTimer !== null)) {
        clearSnapTimer()
        snapTarget()
      }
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
    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: false })
    window.addEventListener('touchend', onTouchEnd, { passive: true })
    window.addEventListener('touchcancel', onTouchCancel, { passive: true })
    window.addEventListener('blur', onWindowBlur)
    window.addEventListener('keydown', onKeyDown)

    return () => {
      stopRaf()
      clearSnapTimer()
      motionQuery.removeEventListener('change', onMotionChange)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('touchend', onTouchEnd)
      window.removeEventListener('touchcancel', onTouchCancel)
      window.removeEventListener('blur', onWindowBlur)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [phase1, phase2, registerGoToScreen])

  // Handle route state / hash navigation (e.g. from internal pages CTA -> Screen 3)
  useEffect(() => {
    const state = location.state as HomeLocationState
    if (state?.agent) setSelectedAgent(state.agent)
    if (state?.note) setInitialNote(state.note)

    if (isFirstLocationEffectRef.current) {
      isFirstLocationEffectRef.current = false
      return
    }

    const nextScreen = resolveTargetScreen(state, location.hash)
    if (nextScreen !== null) {
      goToScreenRef.current(nextScreen)
    }
  }, [location.hash, location.state])

  const scrollToScreen = (index: number) => {
    if (isDivingRef.current) return
    goToScreenRef.current(index)
  }

  const cover1 = useTransform(phase1, screenCover)
  const cover2 = useTransform(phase2, screenCover)
  const curtainY = useTransform(cover1, [0, 1], ['100%', '0%'])
  const returnCurtainY = useTransform(cover2, [0, 1], ['100%', '0%'])

  const heroColor = useTransform(phase1, [0, 0.35], ['#000000', '#ffffff'])
  const heroOpacity = useTransform(phase1, [0, 0.35, 0.62], [1, 0.45, 0])

  const portalOpacity = useTransform([phase1, phase2], ([first, second]: number[]) => {
    return ramp(first, 0.74, 0.96) * (1 - ramp(second, 0.08, 0.58))
  })
  const portalY = useTransform([phase1, phase2], ([first, second]: number[]) => {
    const enter = (1 - ramp(first, 0.72, 1)) * 22
    const leave = ramp(second, 0, 0.55) * -18
    return enter + leave
  })
  const portalPointer = useTransform([phase1, phase2], ([first, second]: number[]): 'auto' | 'none' => {
    return first > 0.9 && second < 0.4 ? 'auto' : 'none'
  })

  const processOpacity = useTransform(phase2, [0.68, 0.92], [0, 1])
  const processY = useTransform(phase2, [0.66, 0.96], [64, 0])
  const processPointer = useTransform(phase2, (value): 'auto' | 'none' => (value > 0.84 ? 'auto' : 'none'))

  // Synchronize Header and SectionRail ink polarity with rising curtains
  const chromeDark = useTransform([cover1, cover2], ([first, second]: number[]) => {
    const onDark = ramp(first, 0.86, 0.97)
    const onReturn = ramp(second, 0.82, 0.96)
    return onDark * (1 - onReturn)
  })

  useEffect(() => {
    const initialDark = chromeDark.get()
    darkProgress.set(initialDark)
    setIsDark(initialDark > 0.5)
  }, [chromeDark, darkProgress, setIsDark])

  useMotionValueEvent(chromeDark, 'change', (value) => {
    darkProgress.set(value)
    setIsDark(value > 0.5)
  })

  return (
    <>
      <main id="main-content" className="scroll-space">
        <div className="stage">
          <div className="white" />
          <motion.div className="curtain noise-surface" style={{ y: curtainY }} />
          <motion.div className="return-curtain" style={{ y: returnCurtainY }} />

          <Hero
            color={heroColor}
            opacity={heroOpacity}
            inactive={activeScreen !== 0}
            onDiscuss={() => scrollToScreen(2)}
            onExploreConstructor={() => scrollToScreen(1)}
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

          <Process
            opacity={processOpacity}
            y={processY}
            pointerEvents={processPointer}
            inactive={activeScreen !== 2}
            selectedAgent={selectedAgent}
            initialNote={initialNote}
            onClearAgent={() => setSelectedAgent(null)}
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
          transition={{ duration: 0.28, delay: 0.36, ease: [0.22, 1, 0.36, 1] }}
          aria-hidden="true"
        />
      )}

      {!isDiving && (
        <SectionRail activeScreen={activeScreen} darkProgress={chromeDark} onSelect={scrollToScreen} />
      )}
    </>
  )
}
