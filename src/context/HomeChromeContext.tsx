import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { useMotionValue, type MotionValue } from 'framer-motion'

type HomeChromeContextValue = {
  /** 0 = light background (black ink), 1 = dark background (white ink) */
  darkProgress: MotionValue<number>
  isDark: boolean
  setIsDark: (value: boolean) => void
  resetChrome: () => void
  menuOpen: boolean
  setMenuOpen: (value: boolean) => void
  registerGoToScreen: (fn: ((index: number) => void) | null) => void
  goToHomeScreen: (index: number) => boolean
}

const HomeChromeContext = createContext<HomeChromeContextValue | null>(null)

export function HomeChromeProvider({ children }: { children: ReactNode }) {
  const darkProgress = useMotionValue(0)
  const [isDark, setIsDark] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const goToScreenRef = useRef<((index: number) => void) | null>(null)

  const resetChrome = useCallback(() => {
    darkProgress.set(0)
    setIsDark(false)
  }, [darkProgress])

  const registerGoToScreen = useCallback((fn: ((index: number) => void) | null) => {
    goToScreenRef.current = fn
  }, [])

  const goToHomeScreen = useCallback((index: number) => {
    if (!goToScreenRef.current) return false
    goToScreenRef.current(index)
    return true
  }, [])

  const value = useMemo(
    () => ({
      darkProgress,
      isDark,
      setIsDark,
      resetChrome,
      menuOpen,
      setMenuOpen,
      registerGoToScreen,
      goToHomeScreen,
    }),
    [darkProgress, isDark, resetChrome, menuOpen, registerGoToScreen, goToHomeScreen],
  )

  return <HomeChromeContext.Provider value={value}>{children}</HomeChromeContext.Provider>
}

export function useHomeChrome() {
  const ctx = useContext(HomeChromeContext)
  if (!ctx) {
    throw new Error('useHomeChrome must be used inside HomeChromeProvider')
  }
  return ctx
}
