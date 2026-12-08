import type { AgentConfig } from '../data/constructor'

export type ConstructorDraftSnapshot = {
  config: AgentConfig
  agentTitle: string | null
  launchDaysLabel: string
  channelsCount: number
  apiConnectorsCount: number
  contourLabel: string
  channelLabels: string[]
  apiLabels: string[]
  briefText: string
  jsonText: string
  updatedAt: number
}

const STORAGE_KEY = 'suntra_constructor_draft_v1'

export function saveConstructorDraft(draft: ConstructorDraftSnapshot): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(draft))
  } catch {
    // Ignore storage quota or privacy mode errors
  }
}

export function loadConstructorDraft(): ConstructorDraftSnapshot | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<ConstructorDraftSnapshot>
    if (!parsed || !parsed.config || !parsed.briefText) return null
    return parsed as ConstructorDraftSnapshot
  } catch {
    return null
  }
}

export function clearConstructorDraft(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // Ignore storage errors
  }
}
