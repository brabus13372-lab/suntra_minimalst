import type { ReactNode } from 'react'
import { useHomeChrome } from '../../context/HomeChromeContext'
import { useLenis } from '../../hooks/useLenis'
import { Footer } from './Footer'

export function PageShell({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
  const { menuOpen } = useHomeChrome()
  useLenis(!menuOpen)

  return (
    <div className={dark ? 'page-shell page-shell--dark' : 'page-shell'}>
      <main id="main-content" className="page-main">
        {children}
      </main>
      <Footer />
    </div>
  )
}
