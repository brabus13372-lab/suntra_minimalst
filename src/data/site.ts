export type NavItem = {
  label: string
  to: string
  index: string
}

export const SITE = {
  name: 'Suntra',
  tagline: 'Автономные ИИ-агенты для корпоративных процессов',
  description:
    'Проектируем и внедряем ИИ-агентов под корпоративные регламенты: клиентские коммуникации, телефония, документооборот, CRM и управленческая отчётность 24/7.',
  contacts: {
    telegramHandle: '@suntra_ai',
    telegramUrl: 'https://t.me/suntra_ai',
    email: 'hello@suntra.ai',
    phone: (import.meta.env.VITE_CONTACT_PHONE as string | undefined)?.trim() || '',
    location: 'Российская Федерация · Внедрение в облачном и локальном контуре',
  },
  legal: {
    company: 'Suntra AI',
    operatorName:
      (import.meta.env.VITE_OPERATOR_NAME as string | undefined)?.trim() ||
      'Suntra AI (укажите полное наименование юридического лица / ИП)',
    inn:
      (import.meta.env.VITE_OPERATOR_INN as string | undefined)?.trim() ||
      'Указывается в договоре и реквизитах оператора',
    ogrn:
      (import.meta.env.VITE_OPERATOR_OGRN as string | undefined)?.trim() ||
      'Указывается в договоре и реквизитах оператора',
    legalAddress:
      (import.meta.env.VITE_OPERATOR_ADDRESS as string | undefined)?.trim() ||
      'Российская Федерация (укажите юридический адрес в VITE_OPERATOR_ADDRESS)',
    privacyEmail:
      (import.meta.env.VITE_PRIVACY_EMAIL as string | undefined)?.trim() || 'hello@suntra.ai',
    policyEffectiveDate: '10 декабря 2026 г.',
    year: new Date().getFullYear(),
  },
} as const

export const NAV_ITEMS: NavItem[] = [
  { index: '01', label: 'Конструктор', to: '/constructor' },
  { index: '02', label: 'Процесс', to: '/process' },
  { index: '03', label: 'Диагностика', to: '/audit' },
  { index: '04', label: 'О нас', to: '/about' },
]

export const HOME_SECTIONS = [
  { index: 0, code: '01', label: 'Введение' },
  { index: 1, code: '02', label: 'Конструктор' },
] as const
