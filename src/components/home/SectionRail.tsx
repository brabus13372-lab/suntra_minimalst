import { motion, useTransform, type MotionValue } from 'framer-motion'
import { useHomeChrome } from '../../context/HomeChromeContext'
import { HOME_SECTIONS } from '../../data/site'

export function SectionRail({
  activeScreen,
  darkProgress,
  onSelect,
}: {
  activeScreen: number
  darkProgress: MotionValue<number>
  onSelect: (index: number) => void
}) {
  const { isDark } = useHomeChrome()
  const color = useTransform(darkProgress, [0, 1], ['#000000', '#ffffff'])

  return (
    <motion.nav
      className={isDark ? 'section-rail section-rail--dark' : 'section-rail section-rail--light'}
      style={{ color }}
      aria-label="Экраны главной страницы"
    >
      {HOME_SECTIONS.map((section) => {
        const active = activeScreen === section.index
        return (
          <button
            key={section.code}
            type="button"
            className={active ? 'section-rail-btn active' : 'section-rail-btn'}
            aria-current={active ? 'step' : undefined}
            onClick={() => onSelect(section.index)}
          >
            <span className="section-rail-label">{section.label}</span>
            <span className="section-rail-code">{section.code}</span>
            <span className="section-rail-bar" aria-hidden="true" />
          </button>
        )
      })}
    </motion.nav>
  )
}
