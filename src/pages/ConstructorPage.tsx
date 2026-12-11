import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { LaunchDrawer, type DrawerTab } from '../components/constructor/ArchitecturePassport'
import { ConstructorSimulation, formatContourShort } from '../components/constructor/ConstructorSimulation'
import { GlossaryModal } from '../components/constructor/GlossaryModal'
import { NodeConfigPanels } from '../components/constructor/NodeConfigPanels'
import { PageShell } from '../components/layout/PageShell'
import {
  CHANNELS,
  CONSTRUCTOR_PRESETS,
  INTEGRATIONS,
  buildArchitectureBriefText,
  buildArchitectureSpecJson,
  computeArchitecturePassport,
  createConfigFromPreset,
  getPresetById,
  isPresetId,
  type AgentConfig,
  type ConstructorMode,
  type FlowNodeId,
  type PresetId,
} from '../data/constructor'
import {
  loadConstructorDraft,
  saveConstructorDraft,
  type ConstructorDraftSnapshot,
} from '../services/constructorDraft'

const PRESET_SHORT: Record<PresetId, string> = {
  messages: 'Сообщения',
  calls: 'Звонки',
  notes: 'Встречи',
  docs: 'Документы',
  crm: 'CRM',
  analytics: 'Аналитика',
}

export function ConstructorPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const presetParam = searchParams.get('preset')
  const restoreDraftRequested = Boolean((location.state as { restoreDraft?: boolean } | null)?.restoreDraft)

  const [config, setConfig] = useState<AgentConfig>(() => {
    if (isPresetId(presetParam) && !restoreDraftRequested) {
      return createConfigFromPreset(presetParam, 'basic')
    }
    const saved = loadConstructorDraft()
    if (saved?.config) {
      return saved.config
    }
    return createConfigFromPreset(isPresetId(presetParam) ? presetParam : 'messages', 'basic')
  })
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('brief')
  const [glossaryOpen, setGlossaryOpen] = useState(false)
  const didSkipInitialPresetSync = useRef(restoreDraftRequested)

  useEffect(() => {
    if (didSkipInitialPresetSync.current) {
      didSkipInitialPresetSync.current = false
      if (config.presetId === 'custom' && searchParams.has('preset')) {
        setSearchParams({}, { replace: true })
      } else if (config.presetId !== 'custom' && presetParam !== config.presetId) {
        setSearchParams({ preset: config.presetId }, { replace: true })
      }
      return
    }
    if (isPresetId(presetParam) && presetParam !== config.presetId) {
      setConfig((prev) => createConfigFromPreset(presetParam, prev.mode))
    }
  }, [presetParam]) // eslint-disable-line react-hooks/exhaustive-deps

  // Keep URL ?preset= in sync when user customizes configuration
  useEffect(() => {
    if (config.presetId === 'custom' && searchParams.has('preset')) {
      setSearchParams({}, { replace: true })
    }
  }, [config.presetId, searchParams, setSearchParams])

  const passport = useMemo(() => computeArchitecturePassport(config), [config])
  const contourShort = formatContourShort(config.security.deploymentContour)

  const draftSnapshot = useMemo<ConstructorDraftSnapshot>(() => {
    const briefText = buildArchitectureBriefText(config, passport)
    const jsonText = buildArchitectureSpecJson(config, passport)
    const presetObj = config.presetId === 'custom' ? null : getPresetById(config.presetId)
    const channelLabels = config.channels.map(
      (id) => CHANNELS.find((ch) => ch.id === id)?.label ?? id,
    )
    const apiLabels = [
      ...config.integrations.map((id) => INTEGRATIONS.find((item) => item.id === id)?.label ?? id),
      ...config.customConnectors.map((c) => c.name),
    ]

    return {
      config,
      agentTitle: presetObj?.title ?? null,
      launchDaysLabel: passport.launchDaysLabel,
      channelsCount: passport.channelsCount,
      apiConnectorsCount: passport.apiConnectorsCount,
      contourLabel: passport.contourLabel,
      channelLabels,
      apiLabels,
      briefText,
      jsonText,
      updatedAt: Date.now(),
    }
  }, [config, passport])

  // Persist live configuration so navigating to /about never loses assembled agent
  useEffect(() => {
    saveConstructorDraft(draftSnapshot)
  }, [draftSnapshot])

  const handleSelectPreset = (presetId: PresetId) => {
    setConfig((prev) => createConfigFromPreset(presetId, prev.mode))
    setSearchParams({ preset: presetId }, { replace: true })
  }

  const handleModeChange = (mode: ConstructorMode) => {
    setConfig((prev) => ({ ...prev, mode }))
  }

  const handleJumpToSection = useCallback((node: FlowNodeId) => {
    const el = document.getElementById(`ctor-sec-${node}`)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [])

  const handleOpenDrawer = useCallback((tab: DrawerTab) => {
    setDrawerTab(tab)
    setDrawerOpen(true)
  }, [])

  const handleLaunchAgent = useCallback(() => {
    setDrawerOpen(false)
    saveConstructorDraft(draftSnapshot)
    const summary = `${draftSnapshot.launchDaysLabel} · ${draftSnapshot.channelsCount} кан. · ${draftSnapshot.apiConnectorsCount} API · ${draftSnapshot.contourLabel}`

    navigate('/about#contact', {
      state: {
        focusForm: true,
        agent: draftSnapshot.agentTitle,
        architectureBrief: draftSnapshot.briefText,
        architectureSummary: summary,
        architectureJson: draftSnapshot.jsonText,
        constructorDraft: draftSnapshot,
        ts: Date.now(),
      },
    })
  }, [draftSnapshot, navigate])

  const scrollToRuntime = useCallback(() => {
    document.getElementById('ctor-runtime')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])

  return (
    <PageShell>
      <div className="ctor-page">
        <div className="ctor-container">
          {/* Compact Top Bar */}
          <div className="ctor-top">
            <div className="ctor-top-row">
              <h1 className="ctor-title">Конструктор агента</h1>

              <div className="ctor-top-actions">
                <button
                  type="button"
                  className="ctor-glossary-btn"
                  onClick={() => setGlossaryOpen(true)}
                >
                  <span>Термины и API</span>
                  <span className="ctor-glossary-q" aria-hidden="true">
                    ?
                  </span>
                </button>

                <div className="ctor-mode" role="group" aria-label="Режим">
                  <button
                    type="button"
                    aria-pressed={config.mode === 'basic'}
                    className={config.mode === 'basic' ? 'ctor-mode-btn is-active' : 'ctor-mode-btn'}
                    onClick={() => handleModeChange('basic')}
                  >
                    Базовый
                  </button>
                  <button
                    type="button"
                    aria-pressed={config.mode === 'expert'}
                    className={config.mode === 'expert' ? 'ctor-mode-btn is-active' : 'ctor-mode-btn'}
                    onClick={() => handleModeChange('expert')}
                  >
                    Эксперт
                  </button>
                </div>
              </div>
            </div>

            <div className="ctor-presets-bar" role="group" aria-label="Готовые сценарии">
              {CONSTRUCTOR_PRESETS.map((preset) => {
                const active = config.presetId === preset.id
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={active}
                    className={active ? 'ctor-preset-pill is-active' : 'ctor-preset-pill'}
                    onClick={() => handleSelectPreset(preset.id)}
                  >
                    {PRESET_SHORT[preset.id]}
                  </button>
                )
              })}
            </div>
          </div>

          {/* 50/50 Split-screen: Left minimal feed, Right sticky live runtime */}
          <div className="ctor-split">
            <div className="ctor-left">
              <NodeConfigPanels config={config} onChange={setConfig} />
            </div>

            <div className="ctor-right">
              <ConstructorSimulation
                config={config}
                passport={passport}
                onJumpToSection={handleJumpToSection}
                onOpenDrawer={handleOpenDrawer}
                onLaunch={handleLaunchAgent}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Mobile sticky bar for quick jump back to test-drive & launch */}
      <div className="ctor-mobile-bar" role="region" aria-label="Действия конструктора">
        <div className="ctor-mobile-bar-meta">
          <span>{passport.launchDaysLabel}</span>
          <span>·</span>
          <span>{contourShort}</span>
          <span>·</span>
          <span>{passport.apiConnectorsCount} API</span>
        </div>
        <div className="ctor-mobile-bar-actions">
          <button type="button" className="ctor-mobile-jump" onClick={scrollToRuntime}>
            ↑ Тест
          </button>
          <button type="button" className="ctor-mobile-launch" onClick={handleLaunchAgent}>
            Запустить →
          </button>
        </div>
      </div>

      <LaunchDrawer
        open={drawerOpen}
        initialTab={drawerTab}
        onClose={() => setDrawerOpen(false)}
        onLaunch={handleLaunchAgent}
        config={config}
        passport={passport}
      />

      <GlossaryModal open={glossaryOpen} onClose={() => setGlossaryOpen(false)} />
    </PageShell>
  )
}
