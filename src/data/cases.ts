export type IndustryKey = 'all' | 'b2b' | 'ecommerce' | 'realestate' | 'medical' | 'logistics' | 'edtech'

export type CaseBeforeAfter = {
  label: string
  before: string
  after: string
}

export type CaseItem = {
  slug: string
  index: string
  industryKey: Exclude<IndustryKey, 'all'>
  industry: string
  clientType: string
  title: string
  headlineMetric: string
  summary: string
  challenge: string
  solution: string
  agentIds: string[]
  stack: string[]
  launchTime: string
  beforeAfter: CaseBeforeAfter[]
}

export const CASE_INDUSTRIES: { key: IndustryKey; label: string }[] = [
  { key: 'all', label: 'Все отрасли' },
  { key: 'b2b', label: 'B2B-продажи' },
  { key: 'ecommerce', label: 'E-commerce' },
  { key: 'realestate', label: 'Недвижимость' },
  { key: 'medical', label: 'Медицина' },
  { key: 'logistics', label: 'Логистика' },
  { key: 'edtech', label: 'EdTech' },
]

export const CASES: CaseItem[] = [
  {
    slug: 'b2b-equipment-sales',
    index: '01',
    industryKey: 'b2b',
    industry: 'B2B-продажи',
    clientType: 'Поставщик промышленного оборудования · 28 менеджеров',
    title: 'Автоматизация квалификации заявок и автосборка КП в Telegram + amoCRM',
    headlineMetric: '−72% ручной переписки',
    summary:
      'Внедрили связку агента сообщений и агента документов: каждый входящий запрос квалифицируется за 4 секунды, а типовое КП собирается и фиксируется в amoCRM без участия менеджера.',
    challenge:
      'До 40% заявок приходили вечером и в выходные — ответ занимал 2–6 часов, часть клиентов уходила к конкурентам. Менеджеры тратили до 3 часов в день на сбор реквизитов и ручное заполнение КП.',
    solution:
      'Подключили агента к Telegram, WhatsApp и почте, обучили на каталоге из 1 400 SKU и правилах скидок. При получении ИНН агент валидирует контрагента, собирает PDF-КП по шаблону и создаёт сделку в amoCRM с готовым резюме.',
    agentIds: ['messages', 'docs', 'crm'],
    stack: ['Telegram', 'WhatsApp', 'amoCRM', 'PDF/DOCX', 'DaData'],
    launchTime: '8 дней',
    beforeAfter: [
      { label: 'Время первого ответа', before: '2 ч 15 мин', after: '4 сек' },
      { label: 'Подготовка типового КП', before: '35 мин', after: '40 сек' },
      { label: 'Конверсия лид → КП', before: '31%', after: '46%' },
    ],
  },
  {
    slug: 'ecommerce-support-24-7',
    index: '02',
    industryKey: 'ecommerce',
    industry: 'E-commerce',
    clientType: 'Федеральный интернет-магазин · 14 000 заказов/мес',
    title: 'Поддержка клиентов 24/7 с прямым доступом к статусам доставки и возвратов',
    headlineMetric: '81% обращений без оператора',
    summary:
      'Агент взял на себя вопросы по наличию, размерам, трекингу и переносу слотов доставки в WhatsApp, Telegram и чате на сайте, освободив команду поддержки для сложных кейсов.',
    challenge:
      'В сезонные распродажи очередь в чате вырастала до 45 минут, падала оценка CSAT, а временный найм операторов не окупался и давал много ошибок по регламентам возврата.',
    solution:
      'Интегрировали агента с RetailCRM и API служб доставки. Агент сам проверяет статус заказа, переносит дату курьера, оформляет заявку на обмен и передаёт оператору только нестандартные претензии.',
    agentIds: ['messages', 'analytics'],
    stack: ['RetailCRM', 'WhatsApp', 'Telegram', 'СДЭК API', 'Web-чат'],
    launchTime: '7 дней',
    beforeAfter: [
      { label: 'Доля авторешённых тикетов', before: '12%', after: '81%' },
      { label: 'Среднее время ответа в пик', before: '42 мин', after: '3 сек' },
      { label: 'Оценка клиентов (CSAT)', before: '4.1 / 5', after: '4.8 / 5' },
    ],
  },
  {
    slug: 'real-estate-voice-crm',
    index: '03',
    industryKey: 'realestate',
    industry: 'Недвижимость',
    clientType: 'Агентство новостроек · 3 200 лидов/мес',
    title: 'Голосовая квалификация лидов за 15 секунд и контроль воронки в Bitrix24',
    headlineMetric: '+31% доходимость до показа',
    summary:
      'Голосовой агент мгновенно перезванивает по заявкам с рекламы, выясняет бюджет, ипотечный статус и район, бронирует созвон с брокером и полностью заполняет карточку в Bitrix24.',
    challenge:
      'Брокеры на показах не успевали вовремя прозванивать входящие заявки с порталов; карточки в Bitrix24 оставались пустыми, а руководитель не видел реальную картину отказов.',
    solution:
      'Настроили SIP-подключение голосового агента с естественной интонацией и обработкой перебиваний. После звонка агент заполняет 11 полей в Bitrix24 и отправляет клиенту подборку объектов в Telegram.',
    agentIds: ['calls', 'crm'],
    stack: ['SIP / Mango Office', 'Bitrix24', 'Telegram', 'Google Calendar'],
    launchTime: '10 дней',
    beforeAfter: [
      { label: 'Скорость дозвона до лида', before: '28 мин', after: '15 сек' },
      { label: 'Заполненность карточек CRM', before: '54%', after: '99%' },
      { label: 'Конверсия в показ', before: '19%', after: '25%' },
    ],
  },
  {
    slug: 'clinic-network-booking',
    index: '04',
    industryKey: 'medical',
    industry: 'Медицина',
    clientType: 'Сеть частных клиник · 4 филиала',
    title: 'Приём входящих звонков без очередей и автоподтверждение визитов пациентов',
    headlineMetric: '0 пропущенных звонков',
    summary:
      'Голосовой агент разгрузил регистратуру: принимает параллельные звонки, подбирает врача и окно в МИС, переносит визиты и накануне подтверждает явку.',
    challenge:
      'В утренние часы терялось до 22% звонков из-за занятости администраторов на стойке, а процент неявки первичных пациентов достигал 18%.',
    solution:
      'Подключили голосового агента к АТС и расписанию врачей. Настроили строгий медицинский регламент: агент не даёт врачебных рекомендаций, но безупречно работает с расписанием, подготовкой к анализам и навигацией.',
    agentIds: ['calls', 'messages'],
    stack: ['IP-телефония', 'МИС API', 'SMS / Telegram', '152-ФЗ контур'],
    launchTime: '9 дней',
    beforeAfter: [
      { label: 'Пропущенные звонки', before: '22%', after: '0%' },
      { label: 'Неявка пациентов', before: '18%', after: '7%' },
      { label: 'Нагрузка на регистратуру', before: '100%', after: '−55%' },
    ],
  },
  {
    slug: 'logistics-docs-1c',
    index: '05',
    industryKey: 'logistics',
    industry: 'Логистика',
    clientType: 'Транспортно-экспедиционная компания · 900 рейсов/мес',
    title: 'Разбор транспортных накладных, счетов и договоров-заявок с выгрузкой в 1С',
    headlineMetric: '×11 скорость обработки документов',
    summary:
      'Агент для документов автоматически считывает PDF и фото ТТН, сверяет ставки, номера авто и реквизиты с заявкой и передаёт проверенный пакет в 1С.',
    challenge:
      'Пять бухгалтеров и логистов вручную перебивали данные из разноформатных сканов и фотографий водителей; опечатки в суммах и датах задерживали закрытие актов на 4–7 дней.',
    solution:
      'Собрали конвейер OCR + проверка бизнес-правил. Все расхождения по ставке, НДС или весу подсвечиваются красным флагом, а корректные документы уходят в 1С в полуавтоматическом режиме.',
    agentIds: ['docs', 'analytics'],
    stack: ['PDF / OCR', '1С', 'Telegram-бот водителей', 'ЭДО'],
    launchTime: '9 дней',
    beforeAfter: [
      { label: 'Разбор 1 комплекта документов', before: '16 мин', after: '1.4 мин' },
      { label: 'Ошибки ручного ввода', before: '6.5%', after: '< 0.4%' },
      { label: 'Скорость выставления актов', before: '5 дней', after: 'В день рейса' },
    ],
  },
  {
    slug: 'edtech-analytics-meetings',
    index: '06',
    industryKey: 'edtech',
    industry: 'EdTech',
    clientType: 'Онлайн-школа · 12 продуктовых команд',
    title: 'Утренние сводки собственнику в Telegram и автопротоколирование встреч',
    headlineMetric: '6.5 ч экономии в неделю на руководителя',
    summary:
      'Объединили аналитику из CRM, платёжных шлюзов и рекламы в единого Telegram-агента, а все рабочие созвоны в Zoom подключили к агенту встреч с автопостановкой задач в Notion.',
    challenge:
      'Сбор еженедельного отчёта по когортам и окупаемости рекламы занимал у аналитика целый день; решения на продуктовых созвонах регулярно терялись между чатами.',
    solution:
      'Подключили read-only витрину данных к аналитическому агенту и настроили ежедневный дайджест в 09:00 + алерты при отклонении ROMI > 15%. Агент встреч оформляет протокол за 1 минуту после Zoom.',
    agentIds: ['analytics', 'notes'],
    stack: ['PostgreSQL', 'Яндекс Метрика', 'Zoom', 'Notion', 'Telegram'],
    launchTime: '6 дней',
    beforeAfter: [
      { label: 'Подготовка отчёта по каналам', before: '6 часов', after: '10 секунд' },
      { label: 'Оформление итогов созвона', before: '25 мин', after: '1 мин' },
      { label: 'Исполнение задач в срок', before: '64%', after: '89%' },
    ],
  },
]

export function getCaseBySlug(slug: string | undefined): CaseItem | undefined {
  if (!slug) return undefined
  return CASES.find((item) => item.slug === slug)
}
