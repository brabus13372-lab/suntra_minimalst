import { useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'

type WorkloadPreset = {
  id: string
  title: string
  sub: string
  agentTitle: string
  volumeLabel: string
  volume: number
  avgMinutes: number
  hourlyCost: number
  automationPct: number
  reactionBefore: string
  reactionAfter: string
  pilotBenchmarkRub: number
}

const PRESETS: WorkloadPreset[] = [
  {
    id: 'messages',
    title: 'Заявки и чаты',
    sub: 'Telegram · WhatsApp · Почта',
    agentTitle: 'Агент для сообщений',
    volumeLabel: 'Обращений и диалогов в месяц',
    volume: 1800,
    avgMinutes: 8,
    hourlyCost: 1100,
    automationPct: 75,
    reactionBefore: '18 мин',
    reactionAfter: '< 5 сек',
    pilotBenchmarkRub: 160000,
  },
  {
    id: 'calls',
    title: 'Звонки и запись',
    sub: 'Входящие · Исходящие · SIP',
    agentTitle: 'Голосовой агент',
    volumeLabel: 'Звонков в месяц',
    volume: 2400,
    avgMinutes: 5,
    hourlyCost: 1000,
    automationPct: 70,
    reactionBefore: '2–5 мин',
    reactionAfter: '< 1 сек',
    pilotBenchmarkRub: 210000,
  },
  {
    id: 'docs',
    title: 'Документы и КП',
    sub: 'Договоры · Счета · Сканы',
    agentTitle: 'Агент для документов',
    volumeLabel: 'Документов и КП в месяц',
    volume: 650,
    avgMinutes: 22,
    hourlyCost: 1450,
    automationPct: 80,
    reactionBefore: '35 мин',
    reactionAfter: '45 сек',
    pilotBenchmarkRub: 190000,
  },
  {
    id: 'bundle',
    title: 'Комплекс процессов',
    sub: 'Чаты + CRM + Аналитика',
    agentTitle: 'Агент для CRM и продаж',
    volumeLabel: 'Сделок и касаний в месяц',
    volume: 3200,
    avgMinutes: 10,
    hourlyCost: 1300,
    automationPct: 75,
    reactionBefore: '25 мин',
    reactionAfter: '< 5 сек',
    pilotBenchmarkRub: 290000,
  },
]

const rubFormatter = new Intl.NumberFormat('ru-RU')

function formatPayback(savedPerMonth: number, benchmark: number): string {
  if (savedPerMonth <= 0) return '—'
  const months = benchmark / savedPerMonth
  if (months < 0.6) return '~ 2–3 недели'
  if (months < 1.1) return '~ 1 месяц'
  if (months > 12) return '> 12 мес.'
  return `~ ${months.toFixed(1)} мес.`
}

export function RoiCalculator() {
  const navigate = useNavigate()
  const radioRefs = useRef<(HTMLButtonElement | null)[]>([])
  const [presetId, setPresetId] = useState(PRESETS[0].id)
  const [volume, setVolume] = useState(PRESETS[0].volume)
  const [avgMinutes, setAvgMinutes] = useState(PRESETS[0].avgMinutes)
  const [hourlyCost, setHourlyCost] = useState(PRESETS[0].hourlyCost)
  const [automationPct, setAutomationPct] = useState(PRESETS[0].automationPct)

  const preset = PRESETS.find((item) => item.id === presetId) ?? PRESETS[0]

  const selectPreset = (next: WorkloadPreset) => {
    setPresetId(next.id)
    setVolume(next.volume)
    setAvgMinutes(next.avgMinutes)
    setHourlyCost(next.hourlyCost)
    setAutomationPct(next.automationPct)
  }

  const handlePresetKeyDown = (event: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIdx = (idx + 1) % PRESETS.length
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIdx = (idx - 1 + PRESETS.length) % PRESETS.length
    }

    if (nextIdx !== null) {
      event.preventDefault()
      selectPreset(PRESETS[nextIdx])
      radioRefs.current[nextIdx]?.focus()
    }
  }

  const savedHoursMonth = Math.round((volume * avgMinutes * (automationPct / 100)) / 60)
  const fteRaw = savedHoursMonth / 160
  const fteLabel = fteRaw < 0.1 ? '< 0.1 штатной единицы' : `≈ ${fteRaw.toFixed(1)} штатных единиц`
  const savedRubMonth = Math.round(savedHoursMonth * hourlyCost)
  const savedRubYear = savedRubMonth * 12
  const payback = formatPayback(savedRubMonth, preset.pilotBenchmarkRub)

  const handleTransferToForm = () => {
    const note = [
      `Расчёт ROI (${preset.title}):`,
      `• Объём: ${rubFormatter.format(volume)} операций/мес по ${avgMinutes} мин`,
      `• Автоматизация: ${automationPct}% → экономия ~${rubFormatter.format(savedHoursMonth)} ч/мес (~${rubFormatter.format(savedRubMonth)} ₽/мес)`,
      `• Ожидаемая окупаемость: ${payback}`,
      'Хотим обсудить пилот и точную оценку под наш процесс.',
    ].join('\n')

    navigate('/about#contact', {
      state: {
        focusForm: true,
        agent: preset.agentTitle,
        note,
        ts: Date.now(),
      },
    })
  }

  return (
    <div className="roi-shell">
      <div className="roi-controls">
        <div>
          <p className="page-eyebrow">01 · Тип нагрузки</p>
          <div className="roi-presets" role="radiogroup" aria-label="Тип автоматизируемой нагрузки">
            {PRESETS.map((item, idx) => (
              <button
                key={item.id}
                ref={(el) => {
                  radioRefs.current[idx] = el
                }}
                type="button"
                role="radio"
                aria-checked={item.id === presetId}
                tabIndex={item.id === presetId ? 0 : -1}
                className={item.id === presetId ? 'roi-preset-btn active' : 'roi-preset-btn'}
                onClick={() => selectPreset(item)}
                onKeyDown={(event) => handlePresetKeyDown(event, idx)}
              >
                <span className="roi-preset-title">{item.title}</span>
                <span className="roi-preset-sub">{item.sub}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="roi-sliders">
          <div className="roi-slider-group">
            <div className="roi-slider-head">
              <label htmlFor="roi-volume" className="roi-slider-label">
                {preset.volumeLabel}
              </label>
              <span className="roi-slider-val">{rubFormatter.format(volume)}</span>
            </div>
            <input
              id="roi-volume"
              className="roi-range"
              type="range"
              min={200}
              max={15000}
              step={100}
              value={volume}
              onChange={(event) => setVolume(Number(event.target.value))}
            />
            <div className="roi-range-bounds">
              <span>200</span>
              <span>15 000</span>
            </div>
          </div>

          <div className="roi-slider-group">
            <div className="roi-slider-head">
              <label htmlFor="roi-minutes" className="roi-slider-label">
                Среднее время ручной обработки
              </label>
              <span className="roi-slider-val">{avgMinutes} мин</span>
            </div>
            <input
              id="roi-minutes"
              className="roi-range"
              type="range"
              min={2}
              max={45}
              step={1}
              value={avgMinutes}
              onChange={(event) => setAvgMinutes(Number(event.target.value))}
            />
            <div className="roi-range-bounds">
              <span>2 мин</span>
              <span>45 мин</span>
            </div>
          </div>

          <div className="roi-slider-group">
            <div className="roi-slider-head">
              <label htmlFor="roi-cost" className="roi-slider-label">
                Стоимость часа сотрудника (с налогами)
              </label>
              <span className="roi-slider-val">{rubFormatter.format(hourlyCost)} ₽</span>
            </div>
            <input
              id="roi-cost"
              className="roi-range"
              type="range"
              min={500}
              max={4000}
              step={50}
              value={hourlyCost}
              onChange={(event) => setHourlyCost(Number(event.target.value))}
            />
            <div className="roi-range-bounds">
              <span>500 ₽</span>
              <span>4 000 ₽</span>
            </div>
          </div>

          <div className="roi-slider-group">
            <div className="roi-slider-head">
              <label htmlFor="roi-pct" className="roi-slider-label">
                Доля задач, которую берёт агент
              </label>
              <span className="roi-slider-val">{automationPct}%</span>
            </div>
            <input
              id="roi-pct"
              className="roi-range"
              type="range"
              min={50}
              max={90}
              step={5}
              value={automationPct}
              onChange={(event) => setAutomationPct(Number(event.target.value))}
            />
            <div className="roi-range-bounds">
              <span>50%</span>
              <span>90%</span>
            </div>
          </div>
        </div>
      </div>

      <div className="roi-result noise-surface">
        <div className="roi-hero-figure" aria-live="polite" aria-atomic="true">
          <p className="roi-hero-label">Ориентировочная экономия ФОТ / мес</p>
          <p className="roi-hero-num">{rubFormatter.format(savedRubMonth)} ₽</p>
          <p className="roi-hero-annual">
            или <span className="mono">{rubFormatter.format(savedRubYear)} ₽</span> в год без учёта роста конверсии
          </p>
        </div>

        <div className="roi-metrics-grid">
          <div className="roi-metric-box">
            <span className="roi-metric-box-label">Высвобождено часов</span>
            <span className="roi-metric-box-val">{rubFormatter.format(savedHoursMonth)} ч / мес</span>
            <span className="roi-metric-box-sub">{fteLabel}</span>
          </div>
          <div className="roi-metric-box">
            <span className="roi-metric-box-label">Окупаемость пилота</span>
            <span className="roi-metric-box-val">{payback}</span>
            <span className="roi-metric-box-sub">запуск за 5–10 дней</span>
          </div>
          <div className="roi-metric-box">
            <span className="roi-metric-box-label">Время реакции</span>
            <span className="roi-metric-box-val">{preset.reactionAfter}</span>
            <span className="roi-metric-box-sub">вместо {preset.reactionBefore}</span>
          </div>
          <div className="roi-metric-box">
            <span className="roi-metric-box-label">Режим работы</span>
            <span className="roi-metric-box-val">24 / 7</span>
            <span className="roi-metric-box-sub">без очередей и больничных</span>
          </div>
        </div>

        <p className="roi-formula mono">
          Формула: объём × мин / 60 × % автоматизации × ставка часа
        </p>

        <p className="roi-disclaimer">
          Расчёт ориентировочный и учитывает только прямую экономию рабочего времени команды. Дополнительный эффект
          даёт рост конверсии за счёт мгновенного ответа и порядка в CRM.
        </p>

        <button type="button" className="btn-light roi-cta-btn" onClick={handleTransferToForm}>
          Отправить расчёт и обсудить внедрение
          <span className="btn-arrow" aria-hidden="true">
            →
          </span>
        </button>
      </div>
    </div>
  )
}
