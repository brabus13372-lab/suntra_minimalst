import { useEffect, useRef, useState } from 'react'
import { motion, useMotionValue, useTransform } from 'framer-motion'
import { Agents } from './components/Agents'
import { Hero } from './components/Hero'
import { Logo } from './components/Logo'
import { Process } from './components/Process'
import { screenCover } from './cover'
import { SphereScene } from './scene/Sphere'

const MAX_SCREEN = 2
const SMOOTH_TIME = 0.3
const MAX_SPEED = 0.98
const WHEEL_SCALE = 1 / 460
const SNAP_THRESHOLD = 0.06
const WHEEL_IDLE_MS = 140
const INERTIA_SETTLE_MS = 180
const INNER_EDGE_PAUSE_MS = 240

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

export default function App() {
  const phase1 = useMotionValue(0)
  const phase2 = useMotionValue(0)
  const goToScreenRef = useRef<(index: number) => void>(() => {})
  const [selectedAgent, setSelectedAgent] = useState<string | null>(null)

  useEffect(() => {
    let current = 0
    let target = 0
    let anchor = 0
    const velocity = { current: 0 }

    let lastWheelAt = 0
    let lastAbsDelta = 0
    let lastInnerScrollAt = 0
    let snapTimer: number | null = null
    let lastFrameTime = performance.now()
    let rafId = 0

    const applyProgress = (value: number) => {
      phase1.set(clamp01(value))
      phase2.set(clamp01(value - 1))
    }

    const clearSnapTimer = () => {
      if (snapTimer !== null) {
        window.clearTimeout(snapTimer)
        snapTimer = null
      }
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
    }

    goToScreenRef.current = goToScreen
    applyProgress(0)

    const tick = (now: number) => {
      const dt = clamp((now - lastFrameTime) / 1000, 0.001, 0.05)
      lastFrameTime = now

      if (Math.abs(target - current) > 0.0003 || Math.abs(velocity.current) > 0.0005) {
        current = smoothDamp(current, target, velocity, SMOOTH_TIME, MAX_SPEED, dt)
        if (Math.abs(target - current) < 0.0004 && Math.abs(velocity.current) < 0.002) {
          current = target
          velocity.current = 0
        }
        applyProgress(current)
      }

      // Advance anchor cleanly once we have arrived at an integer target screen and inertia has quieted
      const roundedTarget = Math.round(target)
      if (
        anchor !== roundedTarget &&
        Math.abs(target - roundedTarget) < 0.001 &&
        Math.abs(current - roundedTarget) < 0.015 &&
        now - lastWheelAt >= INERTIA_SETTLE_MS
      ) {
        anchor = roundedTarget
      }

      rafId = requestAnimationFrame(tick)
    }

    rafId = requestAnimationFrame(tick)

    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey) return
      const deltaY = normalizeWheelDelta(event)
      if (Math.abs(deltaY) <= Math.abs(event.deltaX) && Math.abs(deltaY) < 4) return
      if (deltaY === 0) return

      const now = performance.now()
      const absDelta = Math.abs(deltaY)

      // Allow inner scroll inside overflowing panels (e.g. small screens / mobile)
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

      // Only release anchor to the new screen after arrival + quiet pause (or clear fresh impulse)
      if (anchor !== roundedTarget && arrivedAtTarget && (gap >= INERTIA_SETTLE_MS || isFreshImpulse)) {
        anchor = roundedTarget
      }

      // If still settling on the target screen during dying trackpad inertia, absorb the tail
      const isInertiaTail = gap < INERTIA_SETTLE_MS && absDelta <= Math.max(24, lastAbsDelta * 1.6)
      lastWheelAt = now
      lastAbsDelta = absDelta

      if (anchor !== roundedTarget && arrivedAtTarget && isInertiaTail) {
        return
      }

      const minTarget = Math.max(0, anchor - 1)
      const maxTarget = Math.min(MAX_SCREEN, anchor + 1)
      target = clamp(target + deltaY * WHEEL_SCALE, minTarget, maxTarget)
      scheduleSnap()
    }

    let touchStartY = 0
    let touchStartX = 0
    let touchStartTarget = 0
    let touchInnerScroll = false
    let touchActive = false

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return
      clearSnapTimer()
      touchStartY = event.touches[0].clientY
      touchStartX = event.touches[0].clientX
      touchStartTarget = target
      touchInnerScroll = false
      touchActive = true
    }

    const onTouchMove = (event: TouchEvent) => {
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
    }

    const onTouchEnd = () => {
      if (!touchActive) return
      touchActive = false
      if (touchInnerScroll) {
        touchInnerScroll = false
        return
      }
      snapTarget()
    }

    const onKeyDown = (event: KeyboardEvent) => {
      const el = event.target as HTMLElement | null
      if (
        el &&
        (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)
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

    window.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: false })
    window.addEventListener('touchend', onTouchEnd, { passive: true })
    window.addEventListener('keydown', onKeyDown)

    return () => {
      cancelAnimationFrame(rafId)
      clearSnapTimer()
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('touchend', onTouchEnd)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [phase1, phase2])

  const scrollToProcess = (agentTitle?: string) => {
    if (agentTitle) setSelectedAgent(agentTitle)
    goToScreenRef.current(2)
  }

  const cover1 = useTransform(phase1, screenCover)
  const cover2 = useTransform(phase2, screenCover)
  const curtainY = useTransform(cover1, [0, 1], ['100%', '0%'])
  const creamY = useTransform(cover2, [0, 1], ['100%', '0%'])
  const heroColor = useTransform(phase1, [0, 0.35], ['#000000', '#ffffff'])
  const heroOpacity = useTransform(phase1, [0, 0.35, 0.62], [1, 0.45, 0])
  const agentsOpacity = useTransform([phase1, phase2], ([first, second]: number[]) => {
    return ramp(first, 0.74, 0.96) * (1 - ramp(second, 0.08, 0.58))
  })
  const agentsY = useTransform([phase1, phase2], ([first, second]: number[]) => {
    const enter = (1 - ramp(first, 0.72, 1)) * 22
    const leave = ramp(second, 0, 0.55) * -18
    return enter + leave
  })
  const agentsPointer = useTransform([phase1, phase2], ([first, second]: number[]): 'auto' | 'none' => {
    return first > 0.9 && second < 0.4 ? 'auto' : 'none'
  })
  const processOpacity = useTransform(phase2, [0.68, 0.92], [0, 1])
  const processY = useTransform(phase2, [0.66, 0.96], [64, 0])
  const processPointer = useTransform(phase2, (value): 'auto' | 'none' => (value > 0.84 ? 'auto' : 'none'))
  const logoBlack = useTransform([cover1, cover2], ([first, second]: number[]) => {
    const onDark = ramp(first, 0.86, 0.97)
    const onCream = ramp(second, 0.82, 0.96)
    return 1 - onDark * (1 - onCream)
  })
  const logoWhite = useTransform(logoBlack, (value) => 1 - value)

  return (
    <>
      <div className="scroll-space">
        <div className="stage">
          <div className="white" />
          <motion.div className="curtain" style={{ y: curtainY }} />
          <motion.div className="cream" style={{ y: creamY }} />
          <Hero color={heroColor} opacity={heroOpacity} />
          <Agents opacity={agentsOpacity} y={agentsY} pointerEvents={agentsPointer} onAutomate={scrollToProcess} />
          <Process
            opacity={processOpacity}
            y={processY}
            pointerEvents={processPointer}
            selectedAgent={selectedAgent}
            onClearAgent={() => setSelectedAgent(null)}
          />
        </div>
      </div>
      <SphereScene phase1={phase1} phase2={phase2} />
      <Logo blackOpacity={logoBlack} whiteOpacity={logoWhite} />
    </>
  )
}
