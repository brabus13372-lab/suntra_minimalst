import { useEffect } from 'react'
import Lenis from 'lenis'

export function useLenis(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const touchOrMobileQuery = window.matchMedia('(pointer: coarse), (max-width: 860px)')
    if (motionQuery.matches || touchOrMobileQuery.matches) return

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

    const destroyLenis = () => {
      stopRaf()
      lenis?.destroy()
      lenis = null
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

    const onEnvChange = () => {
      if (motionQuery.matches || touchOrMobileQuery.matches) {
        destroyLenis()
      }
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    motionQuery.addEventListener('change', onEnvChange)
    touchOrMobileQuery.addEventListener('change', onEnvChange)
    startRaf()

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      motionQuery.removeEventListener('change', onEnvChange)
      touchOrMobileQuery.removeEventListener('change', onEnvChange)
      destroyLenis()
    }
  }, [enabled])
}
