import { useEffect } from 'react'
import Lenis from 'lenis'

export function useLenis(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (motionQuery.matches) return

    let lenis: Lenis | null = new Lenis({
      duration: 1.05,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    })

    let rafId = 0
    const stopRaf = () => {
      if (rafId !== 0) {
        cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    const raf = (time: number) => {
      rafId = 0
      if (!lenis || document.hidden) return
      lenis.raf(time)
      rafId = requestAnimationFrame(raf)
    }

    const startRaf = () => {
      if (!lenis || document.hidden || rafId !== 0) return
      rafId = requestAnimationFrame(raf)
    }

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopRaf()
      } else {
        startRaf()
      }
    }

    const onMotionChange = () => {
      if (motionQuery.matches) {
        stopRaf()
        lenis?.destroy()
        lenis = null
      }
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    motionQuery.addEventListener('change', onMotionChange)
    startRaf()

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      motionQuery.removeEventListener('change', onMotionChange)
      stopRaf()
      lenis?.destroy()
      lenis = null
    }
  }, [enabled])
}
