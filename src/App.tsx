import { useEffect, useRef } from 'react'
import { motion, useMotionValue, useTransform } from 'framer-motion'
import Lenis from 'lenis'
import { Agents } from './components/Agents'
import { Hero } from './components/Hero'
import { Logo } from './components/Logo'
import { Process } from './components/Process'
import { screenCover } from './cover'
import { SphereScene } from './scene/Sphere'

function clamp01(value: number) {
  if (!Number.isFinite(value)) return 0
  return Math.min(1, Math.max(0, value))
}

function ramp(value: number, start: number, end: number) {
  if (value <= start) return 0
  if (value >= end) return 1
  return (value - start) / (end - start)
}

export default function App() {
  const phase1 = useMotionValue(0)
  const phase2 = useMotionValue(0)
  const lenisRef = useRef<Lenis | null>(null)

  useEffect(() => {
    const lenis = new Lenis({
      lerp: 0.085,
      smoothWheel: true,
    })
    lenisRef.current = lenis

    const onScroll = () => {
      const viewport = window.innerHeight || 1
      const distance = lenis.scroll / viewport
      phase1.set(clamp01(distance))
      phase2.set(clamp01(distance - 1))
    }

    lenis.on('scroll', onScroll)

    let frame = 0
    const raf = (time: number) => {
      lenis.raf(time)
      frame = requestAnimationFrame(raf)
    }
    frame = requestAnimationFrame(raf)
    onScroll()

    return () => {
      cancelAnimationFrame(frame)
      lenisRef.current = null
      lenis.destroy()
    }
  }, [phase1, phase2])

  const scrollToProcess = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight
    lenisRef.current?.scrollTo(max, { duration: 1.2 })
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
          <Agents opacity={agentsOpacity} pointerEvents={agentsPointer} onAutomate={scrollToProcess} />
          <Process opacity={processOpacity} y={processY} pointerEvents={processPointer} />
        </div>
      </div>
      <SphereScene phase1={phase1} phase2={phase2} />
      <Logo blackOpacity={logoBlack} whiteOpacity={logoWhite} />
    </>
  )
}
