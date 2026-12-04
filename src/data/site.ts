export type NavItem = {
  label: string
  to: string
  index: string
}

export const SITE = {
  name: 'Suntra',
  tagline: 'Автономные ИИ-агенты для бизнеса',
  description:
    'Проектируем и внедряем автономных ИИ-агентов под ваши регламенты: переписка, звонки, встречи, документы, CRM и аналитика 24/7.',
  contacts: {
    telegramHandle: '@suntra_ai',
    telegramUrl: 'https://t.me/suntra_ai',
    email: 'hello@suntra.ai',
    phone: (import.meta.env.VITE_CONTACT_PHONE as string | undefined)?.trim() || '',
    location: 'Россия · Работаем по всему миру',
  },
  legal: {
    company: 'Suntra AI',
    year: new Date().getFullYear(),
  },
} as const

export const NAV_ITEMS: NavItem[] = [
  { index: '01', label: 'Конструктор', to: '/constructor' },
  { index: '02', label: 'Кейсы', to: '/cases' },
  { index: '03', label: 'Процесс', to: '/process' },
  { index: '04', label: 'ROI', to: '/roi' },
  { index: '05', label: 'О нас', to: '/about' },
]

export const HOME_SECTIONS = [
  { index: 0, code: '01', label: 'Введение' },
  { index: 1, code: '02', label: 'Конструктор' },
  { index: 2, code: '03', label: 'Запуск' },
] as const
