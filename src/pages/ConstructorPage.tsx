import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { LaunchDrawer, type DrawerTab } from '../components/constructor/ArchitecturePassport'
import { ConstructorSimulation } from '../components/constructor/ConstructorSimulation'
import { GlossaryModal } from '../components/constructor/GlossaryModal'
import { NodeConfigPanels } from '../components/constructor/NodeConfigPanels'
import { PageShell } from '../components/layout/PageShell'
import {
  CONSTRUCTOR_PRESETS,
  computeArchitecturePassport,
  createConfigFromPreset,
  isPresetId,
  type AgentConfig,
  type ConstructorMode,
  type FlowNodeId,
  type PresetId,
} from '../data/constructor'

const PRESET_SHORT: Record<PresetId, string> = {
  messages: 'Сообщения',
  calls: 'Звонки',
  notes: 'Встречи',
  docs: 'Документы',
  crm: 'CRM',
  analytics: 'Аналитика',
}

export function ConstructorPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const presetParam = searchParams.get('preset')
  const initialPreset: PresetId = isPresetId(presetParam) ? presetParam : 'messages'

  const [config, setConfig] = useState<AgentConfig>(() => createConfigFromPreset(initialPreset, 'basic'))
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('launch')
  const [glossaryOpen, setGlossaryOpen] = useState(false)

  useEffect(() => {
    if (isPresetId(presetParam) && presetParam !== config.presetId) {
      setConfig((prev) => createConfigFromPreset(presetParam, prev.mode))
    }
  }, [presetParam]) // eslint-disable-line react-hooks/exhaustive-deps

  const passport = useMemo(() => computeArchitecturePassport(config), [config])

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

  return (
    <PageShell>
      <div className="ctor-page">
        <div className="ctor-container">
          {/* Compact Top Bar */}
          <header className="ctor-top">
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
          </header>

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
              />
            </div>
          </div>
        </div>
      </div>

      <LaunchDrawer
        open={drawerOpen}
        initialTab={drawerTab}
        onClose={() => setDrawerOpen(false)}
        config={config}
        passport={passport}
      />

      <GlossaryModal open={glossaryOpen} onClose={() => setGlossaryOpen(false)} />
    </PageShell>
  )
}
