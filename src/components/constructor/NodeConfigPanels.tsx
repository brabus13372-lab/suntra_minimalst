import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ACCESS_POLICY_OPTIONS,
  APPROVAL_THRESHOLD_OPTIONS,
  CHANNELS,
  DEPLOYMENT_CONTOURS,
  ESCALATION_SLA_OPTIONS,
  ESCALATION_TRIGGERS,
  HITL_OPTIONS,
  INDEX_SYNC_OPTIONS,
  INTEGRATION_CATEGORIES,
  INTEGRATIONS,
  LLM_CLASS_OPTIONS,
  MEMORY_DEPTH_OPTIONS,
  POPULAR_INTEGRATION_IDS,
  RAG_SOURCES,
  ROLE_PRESETS,
  TONE_OPTIONS,
  VOICE_ENGINE_OPTIONS,
  buildDefaultPrompt,
  getQuickRulesForRole,
  type AgentConfig,
  type ChannelId,
  type ConnectorAccessMode,
  type ConnectorAuthType,
  type ConnectorProtocol,
  type CustomConnector,
  type EscalationTriggerId,
  type IntegrationCategoryId,
  type IntegrationId,
  type RagSourceId,
} from '../../data/constructor'

const PROTOCOLS: ConnectorProtocol[] = ['REST', 'Webhook', 'GraphQL', 'MCP']
const AUTH_TYPES: ConnectorAuthType[] = ['Bearer / API Key', 'OAuth 2.0', 'mTLS / IP-allowlist', 'Webhook HMAC']

const SHORT_HITL: Record<string, string> = {
  'autonomous-exceptions': 'Отвечает сам',
  'critical-gate': 'Согласует важное',
  'draft-approval': 'Готовит черновик',
}

const SHORT_CONTOUR: Record<string, string> = {
  'cloud-ru-152': 'Cloud РФ · 152-ФЗ',
  'dedicated-vpc': 'Выделенный VPC',
  'on-premise': 'On-premise',
}

const SHORT_MEMORY: Record<string, string> = {
  session: 'Один диалог',
  'client-30d': '30 дней',
  'full-crm': 'Вся история + CRM',
}

const SHORT_LLM: Record<string, string> = {
  'frontier-reasoning': 'Умная · Frontier',
  'enterprise-balanced': 'Баланс · Enterprise',
  'low-latency': 'Быстрая · 0.5с',
  'local-onprem': 'Локальная · Open-Weights',
}

const SHORT_VOICE: Record<string, string> = {
  'streaming-barge-in': 'Живой голос · Barge-in',
  'turn-based-voice': 'Пошаговый голос',
  disabled: 'Без голоса',
}

const SHORT_ACCESS_POLICY: Record<string, string> = {
  'least-privilege': 'Минимум прав',
  'rbac-departments': 'По ролям · RBAC',
  'read-only-strict': 'Только чтение',
}

function isPromptCustomizedValue(config: AgentConfig, promptText: string): boolean {
  const defaultPrompt = buildDefaultPrompt({
    rolePreset: config.intelligence.rolePreset,
    customRole: config.intelligence.customRole,
    toneOfVoice: config.intelligence.toneOfVoice,
    maxDiscountPct: config.security.maxDiscountPct,
  }).trim()
  return promptText.trim() !== defaultPrompt
}

function syncPromptIfAuto(next: AgentConfig): AgentConfig {
  if (next.intelligence.isPromptCustomized) return next
  return {
    ...next,
    intelligence: {
      ...next.intelligence,
      systemPrompt: buildDefaultPrompt({
        rolePreset: next.intelligence.rolePreset,
        customRole: next.intelligence.customRole,
        toneOfVoice: next.intelligence.toneOfVoice,
        maxDiscountPct: next.security.maxDiscountPct,
      }),
    },
  }
}

export function NodeConfigPanels({
  config,
  onChange,
}: {
  config: AgentConfig
  onChange: (updater: (prev: AgentConfig) => AgentConfig) => void
}) {
  const [showAllApis, setShowAllApis] = useState(false)
  const [promptExpanded, setPromptExpanded] = useState(false)
  const [thresholdOpen, setThresholdOpen] = useState(false)
  const thresholdRef = useRef<HTMLDivElement>(null)
  const [apiSearch, setApiSearch] = useState('')
  const [apiCategory, setApiCategory] = useState<'all' | IntegrationCategoryId | 'custom'>('all')

  const [customName, setCustomName] = useState('')
  const [customProtocol, setCustomProtocol] = useState<ConnectorProtocol>('REST')
  const [customAccess, setCustomAccess] = useState<ConnectorAccessMode>('read-only')
  const [customEndpoint, setCustomEndpoint] = useState('')
  const [customAuth, setCustomAuth] = useState<ConnectorAuthType>('Bearer / API Key')
  const [customError, setCustomError] = useState('')

  const isExpert = config.mode === 'expert'
  const apiExpanded = isExpert || showAllApis
  const isStrictReadOnly = config.security.accessPolicy === 'read-only-strict'
  const quickRules = useMemo(
    () => getQuickRulesForRole(config.intelligence.rolePreset),
    [config.intelligence.rolePreset],
  )

  useEffect(() => {
    if (!thresholdOpen) return
    const onPointerDown = (event: PointerEvent) => {
      if (thresholdRef.current && !thresholdRef.current.contains(event.target as Node)) {
        setThresholdOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setThresholdOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [thresholdOpen])

  useEffect(() => {
    if (!promptExpanded) return
    const prevBodyOverflow = document.body.style.overflow
    const prevHtmlOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPromptExpanded(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevBodyOverflow
      document.documentElement.style.overflow = prevHtmlOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [promptExpanded])

  const toggleChannel = (id: ChannelId) => {
    onChange((prev) => {
      const exists = prev.channels.includes(id)
      const nextChannels = exists ? prev.channels.filter((c) => c !== id) : [...prev.channels, id]
      const nextVoice =
        !exists && id === 'sip' && prev.intelligence.voiceEngine === 'disabled'
          ? 'streaming-barge-in'
          : prev.intelligence.voiceEngine
      return {
        ...prev,
        presetId: 'custom',
        channels: nextChannels,
        intelligence: { ...prev.intelligence, voiceEngine: nextVoice },
      }
    })
  }

  const toggleRagSource = (id: RagSourceId) => {
    onChange((prev) => {
      const exists = prev.intelligence.ragSources.includes(id)
      return {
        ...prev,
        presetId: 'custom',
        intelligence: {
          ...prev.intelligence,
          ragSources: exists
            ? prev.intelligence.ragSources.filter((r) => r !== id)
            : [...prev.intelligence.ragSources, id],
        },
      }
    })
  }

  const toggleIntegration = (id: IntegrationId, defaultAccess: ConnectorAccessMode) => {
    onChange((prev) => {
      const exists = prev.integrations.includes(id)
      const nextIntegrations = exists
        ? prev.integrations.filter((item) => item !== id)
        : [...prev.integrations, id]
      const nextAccess = { ...prev.integrationAccess }
      if (!exists && !nextAccess[id]) {
        nextAccess[id] = defaultAccess
      }
      return {
        ...prev,
        presetId: 'custom',
        integrations: nextIntegrations,
        integrationAccess: nextAccess,
      }
    })
  }

  const setIntegrationAccess = (id: IntegrationId, mode: ConnectorAccessMode) => {
    onChange((prev) => ({
      ...prev,
      presetId: 'custom',
      integrationAccess: { ...prev.integrationAccess, [id]: mode },
    }))
  }

  const handleAddCustomConnector = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = customName.trim()
    if (!trimmed) {
      setCustomError('Введите название сервиса')
      return
    }
    const next: CustomConnector = {
      id: `custom-${Date.now().toString(36)}`,
      name: trimmed,
      protocol: customProtocol,
      accessMode: customAccess,
      endpoint: customEndpoint.trim(),
      authType: customAuth,
    }
    onChange((prev) => ({
      ...prev,
      presetId: 'custom',
      customConnectors: [...prev.customConnectors, next],
    }))
    setCustomName('')
    setCustomEndpoint('')
    setCustomError('')
  }

  const removeCustomConnector = (id: string) => {
    onChange((prev) => ({
      ...prev,
      presetId: 'custom',
      customConnectors: prev.customConnectors.filter((c) => c.id !== id),
    }))
  }

  const toggleEscalationTrigger = (id: EscalationTriggerId) => {
    onChange((prev) => {
      const exists = prev.security.escalationTriggers.includes(id)
      return {
        ...prev,
        presetId: 'custom',
        security: {
          ...prev.security,
          escalationTriggers: exists
            ? prev.security.escalationTriggers.filter((t) => t !== id)
            : [...prev.security.escalationTriggers, id],
        },
      }
    })
  }

  const handlePromptChange = (value: string) => {
    onChange((prev) => ({
      ...prev,
      presetId: 'custom',
      intelligence: {
        ...prev.intelligence,
        systemPrompt: value,
        isPromptCustomized: isPromptCustomizedValue(prev, value),
      },
    }))
  }

  const handleAppendRule = (rule: string) => {
    onChange((prev) => {
      const raw = prev.intelligence.systemPrompt
      const ruleTrimmed = rule.trim()
      const hasRule = raw.includes(rule)
      let nextPrompt: string

      if (hasRule) {
        const lines = raw.split('\n')
        const nextLines: string[] = []
        for (const line of lines) {
          if (line.trim() === ruleTrimmed) {
            continue
          }
          if (line.includes(rule)) {
            const cleaned = line.replace(rule, '').replace(/ {2,}/g, ' ').trimEnd()
            if (cleaned.trim() !== '') nextLines.push(cleaned)
          } else {
            nextLines.push(line)
          }
        }
        nextPrompt = nextLines.join('\n').replace(/\n{3,}/g, '\n\n').trim()
      } else {
        const trimmed = raw.trimEnd()
        nextPrompt = trimmed ? `${trimmed}\n${rule}` : rule
      }

      return {
        ...prev,
        presetId: 'custom',
        intelligence: {
          ...prev.intelligence,
          systemPrompt: nextPrompt,
          isPromptCustomized: isPromptCustomizedValue(prev, nextPrompt),
        },
      }
    })
  }

  const handleResetPrompt = () => {
    onChange((prev) => ({
      ...prev,
      intelligence: {
        ...prev.intelligence,
        isPromptCustomized: false,
        systemPrompt: buildDefaultPrompt({
          rolePreset: prev.intelligence.rolePreset,
          customRole: prev.intelligence.customRole,
          toneOfVoice: prev.intelligence.toneOfVoice,
          maxDiscountPct: prev.security.maxDiscountPct,
        }),
      },
    }))
  }

  const visibleBasicIntegrations = useMemo(() => {
    const ids = new Set<IntegrationId>([...POPULAR_INTEGRATION_IDS, ...config.integrations])
    return INTEGRATIONS.filter((item) => ids.has(item.id))
  }, [config.integrations])

  const filteredIntegrations = useMemo(() => {
    if (apiCategory === 'custom') return []
    const q = apiSearch.trim().toLowerCase()
    return INTEGRATIONS.filter((item) => {
      const matchCat = apiCategory === 'all' || item.category === apiCategory
      if (!matchCat) return false
      if (!q) return true
      return (
        item.label.toLowerCase().includes(q) ||
        item.protocol.toLowerCase().includes(q) ||
        item.tags.some((tag) => tag.toLowerCase().includes(q))
      )
    })
  }, [apiCategory, apiSearch])

  const hiddenApiCount = Math.max(0, INTEGRATIONS.length - visibleBasicIntegrations.length)

  return (
    <div className="ctor-feed">
      {/* Expert Prompt Editor right at top (immediately visible without scrolling) */}
      {isExpert && (
        <section id="ctor-sec-prompt" className="ctor-group ctor-group--prompt" aria-labelledby="ctor-h-prompt">
          <div className="ctor-group-head">
            <h2 id="ctor-h-prompt">Инструкция агента (Промпт)</h2>
            <div className="ctor-prompt-head-actions">
              {config.intelligence.isPromptCustomized && (
                <button type="button" className="ctor-link-btn" onClick={handleResetPrompt}>
                  Сбросить
                </button>
              )}
              <button
                type="button"
                className="ctor-expand-btn"
                onClick={() => setPromptExpanded(true)}
              >
                Развернуть ⤢
              </button>
            </div>
          </div>

          <textarea
            className="ctor-prompt-area"
            rows={5}
            data-lenis-prevent=""
            value={config.intelligence.systemPrompt}
            onChange={(e) => handlePromptChange(e.target.value)}
            placeholder="Напишите правила для агента..."
            aria-label="Инструкция агента"
          />

          <div className="ctor-chips ctor-chips--compact">
            {quickRules.map((item) => {
              const applied = config.intelligence.systemPrompt.includes(item.rule)
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={applied}
                  className={applied ? 'ctor-tab-pill is-active' : 'ctor-tab-pill'}
                  onClick={() => handleAppendRule(item.rule)}
                >
                  {item.label}
                </button>
              )
            })}
          </div>
        </section>
      )}

      {/* 01 · Каналы */}
      <section id="ctor-sec-channels" className="ctor-group" aria-labelledby="ctor-h-channels">
        <div className="ctor-group-head">
          <h2 id="ctor-h-channels">Каналы</h2>
        </div>
        <div className="ctor-chips">
          {CHANNELS.map((channel) => {
            const active = config.channels.includes(channel.id)
            return (
              <button
                key={channel.id}
                type="button"
                aria-pressed={active}
                className={active ? 'ctor-chip is-active' : 'ctor-chip'}
                onClick={() => toggleChannel(channel.id)}
              >
                {channel.label}
              </button>
            )
          })}
        </div>
      </section>

      {/* 02 · Знания и стиль */}
      <section id="ctor-sec-intelligence" className="ctor-group" aria-labelledby="ctor-h-intelligence">
        <div className="ctor-group-head">
          <h2 id="ctor-h-intelligence">Знания и стиль</h2>
        </div>

        <div className="ctor-subgroup">
          <span className="ctor-label">Роль</span>
          <div className="ctor-chips">
            {ROLE_PRESETS.map((role) => {
              const active = config.intelligence.rolePreset === role.id
              return (
                <button
                  key={role.id}
                  type="button"
                  aria-pressed={active}
                  className={active ? 'ctor-chip is-active' : 'ctor-chip'}
                  onClick={() =>
                    onChange((prev) =>
                      syncPromptIfAuto({
                        ...prev,
                        presetId: 'custom',
                        intelligence: { ...prev.intelligence, rolePreset: role.id },
                      }),
                    )
                  }
                >
                  {role.label}
                </button>
              )
            })}
          </div>
          {config.intelligence.rolePreset === 'custom' && (
            <input
              type="text"
              className="ctor-input"
              placeholder="Роль агента..."
              value={config.intelligence.customRole}
              onChange={(e) =>
                onChange((prev) =>
                  syncPromptIfAuto({
                    ...prev,
                    presetId: 'custom',
                    intelligence: { ...prev.intelligence, customRole: e.target.value },
                  }),
                )
              }
            />
          )}
        </div>

        <div className="ctor-subgroup">
          <span className="ctor-label">Тон общения</span>
          <div className="ctor-chips">
            {TONE_OPTIONS.map((tone) => {
              const active = config.intelligence.toneOfVoice === tone.id
              return (
                <button
                  key={tone.id}
                  type="button"
                  aria-pressed={active}
                  className={active ? 'ctor-chip is-active' : 'ctor-chip'}
                  onClick={() =>
                    onChange((prev) =>
                      syncPromptIfAuto({
                        ...prev,
                        presetId: 'custom',
                        intelligence: { ...prev.intelligence, toneOfVoice: tone.id },
                      }),
                    )
                  }
                >
                  {tone.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="ctor-subgroup">
          <span className="ctor-label">База знаний</span>
          <div className="ctor-chips">
            {RAG_SOURCES.map((source) => {
              const active = config.intelligence.ragSources.includes(source.id)
              return (
                <button
                  key={source.id}
                  type="button"
                  aria-pressed={active}
                  className={active ? 'ctor-chip is-active' : 'ctor-chip'}
                  onClick={() => toggleRagSource(source.id)}
                >
                  {source.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="ctor-subgroup">
          <span className="ctor-label">Память</span>
          <div className="ctor-chips">
            {MEMORY_DEPTH_OPTIONS.map((opt) => {
              const active = config.intelligence.memoryDepth === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  className={active ? 'ctor-chip is-active' : 'ctor-chip'}
                  onClick={() =>
                    onChange((prev) => ({
                      ...prev,
                      presetId: 'custom',
                      intelligence: { ...prev.intelligence, memoryDepth: opt.id },
                    }))
                  }
                >
                  {SHORT_MEMORY[opt.id] ?? opt.label}
                </button>
              )
            })}
          </div>
        </div>

        {isExpert && (
          <div className="ctor-expert-strip">
            <div className="ctor-subgroup">
              <span className="ctor-label">Модель LLM</span>
              <div className="ctor-chips">
                {LLM_CLASS_OPTIONS.map((llm) => {
                  const active = config.intelligence.llmClass === llm.id
                  return (
                    <button
                      key={llm.id}
                      type="button"
                      aria-pressed={active}
                      className={active ? 'ctor-chip is-active' : 'ctor-chip'}
                      onClick={() =>
                        onChange((prev) => ({
                          ...prev,
                          presetId: 'custom',
                          intelligence: { ...prev.intelligence, llmClass: llm.id },
                        }))
                      }
                    >
                      {SHORT_LLM[llm.id] ?? llm.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="ctor-subgroup">
              <span className="ctor-label">Голосовой движок</span>
              <div className="ctor-chips">
                {VOICE_ENGINE_OPTIONS.map((v) => {
                  const active = config.intelligence.voiceEngine === v.id
                  return (
                    <button
                      key={v.id}
                      type="button"
                      aria-pressed={active}
                      className={active ? 'ctor-chip is-active' : 'ctor-chip'}
                      onClick={() =>
                        onChange((prev) => ({
                          ...prev,
                          presetId: 'custom',
                          intelligence: { ...prev.intelligence, voiceEngine: v.id },
                        }))
                      }
                    >
                      {SHORT_VOICE[v.id] ?? v.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="ctor-subgroup">
              <span className="ctor-label">Обновление базы знаний</span>
              <div className="ctor-chips">
                {INDEX_SYNC_OPTIONS.map((sync) => {
                  const active = config.intelligence.indexSync === sync.id
                  return (
                    <button
                      key={sync.id}
                      type="button"
                      aria-pressed={active}
                      className={active ? 'ctor-chip is-active' : 'ctor-chip'}
                      onClick={() =>
                        onChange((prev) => ({
                          ...prev,
                          presetId: 'custom',
                          intelligence: { ...prev.intelligence, indexSync: sync.id },
                        }))
                      }
                    >
                      {sync.label}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 03 · Сервисы и API */}
      <section id="ctor-sec-integrations" className="ctor-group" aria-labelledby="ctor-h-integrations">
        <div className="ctor-group-head">
          <h2 id="ctor-h-integrations">Сервисы и API</h2>
        </div>

        {!apiExpanded ? (
          <div className="ctor-chips">
            {visibleBasicIntegrations.map((item) => {
              const active = config.integrations.includes(item.id)
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  className={active ? 'ctor-chip is-active' : 'ctor-chip'}
                  onClick={() => toggleIntegration(item.id, item.defaultAccess)}
                >
                  {item.label}
                </button>
              )
            })}
            {config.customConnectors.map((conn) => (
              <button
                key={conn.id}
                type="button"
                className="ctor-chip is-active"
                onClick={() => setShowAllApis(true)}
              >
                {conn.name} · {conn.protocol}
              </button>
            ))}
            <button
              type="button"
              className="ctor-chip ctor-chip--more"
              onClick={() => setShowAllApis(true)}
            >
              {hiddenApiCount > 0 ? `+ Ещё ${hiddenApiCount} / Свой API` : '+ Свой API'}
            </button>
          </div>
        ) : (
          <div className="ctor-api-expanded">
            <div className="ctor-api-controls">
              <input
                type="search"
                className="ctor-input"
                placeholder="Поиск: CRM, 1С, PostgreSQL, Jira..."
                value={apiSearch}
                onChange={(e) => setApiSearch(e.target.value)}
                aria-label="Поиск сервисов"
              />
              {!isExpert && (
                <button
                  type="button"
                  className="ctor-link-btn"
                  onClick={() => setShowAllApis(false)}
                >
                  Свернуть
                </button>
              )}
            </div>

            <div className="ctor-chips ctor-chips--compact" role="group" aria-label="Категории">
              {INTEGRATION_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  aria-pressed={apiCategory === cat.id}
                  className={apiCategory === cat.id ? 'ctor-tab-pill is-active' : 'ctor-tab-pill'}
                  onClick={() => setApiCategory(cat.id)}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {apiCategory !== 'custom' && (
              <div className="ctor-chips">
                {filteredIntegrations.map((item) => {
                  const active = config.integrations.includes(item.id)
                  const access = config.integrationAccess[item.id] ?? item.defaultAccess
                  return (
                    <div key={item.id} className={active ? 'ctor-api-pill is-active' : 'ctor-api-pill'}>
                      <button
                        type="button"
                        aria-pressed={active}
                        className="ctor-api-pill-main"
                        onClick={() => toggleIntegration(item.id, item.defaultAccess)}
                      >
                        {item.label}
                      </button>
                      {active && (
                        <button
                          type="button"
                          className={isStrictReadOnly ? 'ctor-api-mode is-locked' : 'ctor-api-mode'}
                          disabled={isStrictReadOnly}
                          title={
                            isStrictReadOnly
                              ? 'Выбрана политика «Только чтение» — запись отключена'
                              : 'Нажмите, чтобы переключить Чтение / Запись'
                          }
                          onClick={() => {
                            if (isStrictReadOnly) return
                            setIntegrationAccess(item.id, access === 'read-only' ? 'read-write' : 'read-only')
                          }}
                        >
                          {isStrictReadOnly ? 'Чтение (политика)' : access === 'read-only' ? 'Чтение' : 'Запись'}
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            )}

            {/* Custom API builder */}
            <form className="ctor-custom-box" onSubmit={handleAddCustomConnector}>
              <span className="ctor-label">Свой API</span>
              <div className="ctor-custom-inputs">
                <input
                  type="text"
                  className="ctor-input"
                  placeholder="Система (ERP, Склад...)"
                  value={customName}
                  onChange={(e) => {
                    setCustomName(e.target.value)
                    if (customError) setCustomError('')
                  }}
                />
                <input
                  type="text"
                  className="ctor-input"
                  placeholder="URL / OpenAPI"
                  value={customEndpoint}
                  onChange={(e) => setCustomEndpoint(e.target.value)}
                />
              </div>

              <div className="ctor-custom-row-inline">
                <div className="ctor-seg">
                  {PROTOCOLS.map((proto) => (
                    <button
                      key={proto}
                      type="button"
                      className={customProtocol === proto ? 'is-active' : ''}
                      onClick={() => setCustomProtocol(proto)}
                    >
                      {proto}
                    </button>
                  ))}
                </div>
                <div className="ctor-seg">
                  <button
                    type="button"
                    className={customAccess === 'read-only' ? 'is-active' : ''}
                    onClick={() => setCustomAccess('read-only')}
                  >
                    Чтение
                  </button>
                  <button
                    type="button"
                    className={customAccess === 'read-write' ? 'is-active' : ''}
                    onClick={() => setCustomAccess('read-write')}
                  >
                    Запись
                  </button>
                </div>
                <button type="submit" className="ctor-btn-sm">
                  + Добавить
                </button>
              </div>

              {isExpert && (
                <div className="ctor-chips ctor-chips--compact" role="group" aria-label="Авторизация API">
                  {AUTH_TYPES.map((auth) => (
                    <button
                      key={auth}
                      type="button"
                      aria-pressed={customAuth === auth}
                      className={customAuth === auth ? 'ctor-tab-pill is-active' : 'ctor-tab-pill'}
                      onClick={() => setCustomAuth(auth)}
                    >
                      {auth}
                    </button>
                  ))}
                </div>
              )}

              {customError && (
                <p className="ctor-err" role="alert">
                  {customError}
                </p>
              )}

              {config.customConnectors.length > 0 && (
                <div className="ctor-custom-tags">
                  {config.customConnectors.map((conn) => (
                    <span key={conn.id} className="ctor-custom-tag">
                      <span>
                        {conn.name} · {conn.protocol} ·{' '}
                        {isStrictReadOnly ? 'Чтение (политика)' : conn.accessMode === 'read-only' ? 'Чтение' : 'Запись'}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeCustomConnector(conn.id)}
                        aria-label={`Удалить ${conn.name}`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </form>
          </div>
        )}
      </section>

      {/* 04 · Правила и защита */}
      <section id="ctor-sec-security" className="ctor-group" aria-labelledby="ctor-h-security">
        <div className="ctor-group-head">
          <h2 id="ctor-h-security">Правила и защита</h2>
        </div>

        <div className="ctor-subgroup">
          <span className="ctor-label">Самостоятельность</span>
          <div className="ctor-chips">
            {HITL_OPTIONS.map((opt) => {
              const active = config.security.hitlMode === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  className={active ? 'ctor-chip is-active' : 'ctor-chip'}
                  onClick={() =>
                    onChange((prev) => ({
                      ...prev,
                      presetId: 'custom',
                      security: { ...prev.security, hitlMode: opt.id },
                    }))
                  }
                >
                  {SHORT_HITL[opt.id] ?? opt.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="ctor-subgroup">
          <div className="ctor-range-top">
            <label htmlFor="ctor-discount-limit" className="ctor-label">
              Лимит скидки без менеджера
            </label>
            <span className="ctor-range-num">{config.security.maxDiscountPct}%</span>
          </div>
          <input
            id="ctor-discount-limit"
            type="range"
            min={0}
            max={25}
            step={1}
            className="ctor-range"
            value={config.security.maxDiscountPct}
            onChange={(e) =>
              onChange((prev) =>
                syncPromptIfAuto({
                  ...prev,
                  presetId: 'custom',
                  security: { ...prev.security, maxDiscountPct: Number(e.target.value) },
                }),
              )
            }
          />
          <div className="ctor-range-bounds">
            <span>0%</span>
            <span>25%</span>
          </div>
        </div>

        <div className="ctor-subgroup">
          <span className="ctor-label">Где хранятся данные</span>
          <div className="ctor-chips">
            {DEPLOYMENT_CONTOURS.map((contour) => {
              const active = config.security.deploymentContour === contour.id
              return (
                <button
                  key={contour.id}
                  type="button"
                  aria-pressed={active}
                  className={active ? 'ctor-chip is-active' : 'ctor-chip'}
                  onClick={() =>
                    onChange((prev) => ({
                      ...prev,
                      presetId: 'custom',
                      security: { ...prev.security, deploymentContour: contour.id },
                    }))
                  }
                >
                  {SHORT_CONTOUR[contour.id] ?? contour.label}
                </button>
              )
            })}
          </div>
        </div>

        {isExpert && (
          <div className="ctor-expert-strip">
            <div className="ctor-subgroup">
              <span id="ctor-threshold-label" className="ctor-label">
                Порог суммы без согласования
              </span>
              <div className="ctor-dropdown" ref={thresholdRef}>
                <button
                  id="ctor-threshold"
                  type="button"
                  className={thresholdOpen ? 'ctor-dropdown-btn is-open' : 'ctor-dropdown-btn'}
                  aria-haspopup="listbox"
                  aria-expanded={thresholdOpen}
                  aria-labelledby="ctor-threshold-label ctor-threshold"
                  onClick={() => setThresholdOpen((prev) => !prev)}
                >
                  <span>{config.security.approvalThreshold}</span>
                  <span className="ctor-dropdown-arrow" aria-hidden="true">
                    {thresholdOpen ? '▴' : '▾'}
                  </span>
                </button>

                {thresholdOpen && (
                  <div className="ctor-dropdown-menu" role="listbox" aria-labelledby="ctor-threshold-label">
                    {APPROVAL_THRESHOLD_OPTIONS.map((opt) => {
                      const selected = config.security.approvalThreshold === opt
                      return (
                        <button
                          key={opt}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          className={selected ? 'ctor-dropdown-opt is-selected' : 'ctor-dropdown-opt'}
                          onClick={() => {
                            onChange((prev) => ({
                              ...prev,
                              presetId: 'custom',
                              security: { ...prev.security, approvalThreshold: opt },
                            }))
                            setThresholdOpen(false)
                          }}
                        >
                          {opt}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="ctor-subgroup">
              <span className="ctor-label">SLA эскалации</span>
              <div className="ctor-chips">
                {ESCALATION_SLA_OPTIONS.map((sla) => {
                  const active = config.security.escalationSla === sla.id
                  return (
                    <button
                      key={sla.id}
                      type="button"
                      aria-pressed={active}
                      className={active ? 'ctor-chip is-active' : 'ctor-chip'}
                      onClick={() =>
                        onChange((prev) => ({
                          ...prev,
                          presetId: 'custom',
                          security: { ...prev.security, escalationSla: sla.id },
                        }))
                      }
                    >
                      {sla.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="ctor-subgroup">
              <span className="ctor-label">Когда передавать менеджеру</span>
              <div className="ctor-chips">
                {ESCALATION_TRIGGERS.map((trigger) => {
                  const active = config.security.escalationTriggers.includes(trigger.id)
                  return (
                    <button
                      key={trigger.id}
                      type="button"
                      aria-pressed={active}
                      className={active ? 'ctor-chip is-active' : 'ctor-chip'}
                      onClick={() => toggleEscalationTrigger(trigger.id)}
                    >
                      {trigger.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="ctor-subgroup">
              <span className="ctor-label">Права доступа</span>
              <div className="ctor-chips">
                {ACCESS_POLICY_OPTIONS.map((policy) => {
                  const active = config.security.accessPolicy === policy.id
                  return (
                    <button
                      key={policy.id}
                      type="button"
                      aria-pressed={active}
                      className={active ? 'ctor-chip is-active' : 'ctor-chip'}
                      onClick={() =>
                        onChange((prev) => ({
                          ...prev,
                          presetId: 'custom',
                          security: { ...prev.security, accessPolicy: policy.id },
                        }))
                      }
                    >
                      {SHORT_ACCESS_POLICY[policy.id] ?? policy.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="ctor-subgroup">
              <div className="ctor-range-top">
                <label className="ctor-check">
                  <input
                    type="checkbox"
                    checked={config.security.auditLogs}
                    onChange={(e) =>
                      onChange((prev) => ({
                        ...prev,
                        presetId: 'custom',
                        security: { ...prev.security, auditLogs: e.target.checked },
                      }))
                    }
                  />
                  <span>Аудит-логи</span>
                </label>

                {config.security.auditLogs && (
                  <div className="ctor-seg">
                    {([30, 90, 365] as const).map((days) => (
                      <button
                        key={days}
                        type="button"
                        className={config.security.logRetentionDays === days ? 'is-active' : ''}
                        onClick={() =>
                          onChange((prev) => ({
                            ...prev,
                            presetId: 'custom',
                            security: { ...prev.security, logRetentionDays: days },
                          }))
                        }
                      >
                        {days} дн.
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      <AnimatePresence>
        {promptExpanded && (
          <div className="prompt-modal-root" role="dialog" aria-modal="true" aria-label="Редактор инструкции агента">
            <motion.div
              className="drawer-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setPromptExpanded(false)}
            />
            <motion.div
              className="prompt-modal-card"
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="prompt-modal-head">
                <h3>Инструкция агента (Промпт)</h3>
                <button
                  type="button"
                  className="drawer-close"
                  onClick={() => setPromptExpanded(false)}
                  aria-label="Свернуть"
                >
                  ×
                </button>
              </div>

              <textarea
                className="prompt-modal-area"
                data-lenis-prevent=""
                value={config.intelligence.systemPrompt}
                onChange={(e) => handlePromptChange(e.target.value)}
                placeholder="Напишите правила и сценарии поведения агента..."
                aria-label="Расширенный редактор инструкции агента"
                autoFocus
              />

              <div className="ctor-chips ctor-chips--compact">
                {quickRules.map((item) => {
                  const applied = config.intelligence.systemPrompt.includes(item.rule)
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={applied}
                      className={applied ? 'ctor-tab-pill is-active' : 'ctor-tab-pill'}
                      onClick={() => handleAppendRule(item.rule)}
                    >
                      {item.label}
                    </button>
                  )
                })}
              </div>

              <div className="prompt-modal-foot">
                {config.intelligence.isPromptCustomized ? (
                  <button type="button" className="drawer-ghost-btn" onClick={handleResetPrompt}>
                    Сбросить по умолчанию
                  </button>
                ) : (
                  <span className="ctor-label">{config.intelligence.systemPrompt.length} симв.</span>
                )}
                <button
                  type="button"
                  className="drawer-black-btn"
                  onClick={() => setPromptExpanded(false)}
                >
                  Готово
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}
