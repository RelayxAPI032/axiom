import type { RelayProviderChannelId } from './relay-endpoint-config'

export type RelayReasoningEffort = 'low' | 'medium' | 'high' | 'xhigh'
export type RelayCodexReasoningLevel =
  | 'none'
  | 'minimal'
  | 'low'
  | 'medium'
  | 'high'
  | 'xhigh'
  | 'max'

export type RelayCodexModel = {
  displayName: string
  model: string
  contextWindow: number
  reasoningLevels: RelayCodexReasoningLevel[]
  defaultReasoningLevel: RelayCodexReasoningLevel
  fast: boolean
  lite: boolean
  toolMode: 'default' | 'direct' | 'code_mode_only'
}

export type RelaySlotConfigOverrides = {
  defaultModel?: string
  contextWindow?: number
  maxOutputTokens?: number
  reasoningEffort?: RelayReasoningEffort
  note?: string
  website?: string
  codexModels?: RelayCodexModel[]
}

export type RelayKeySlotPublic = RelaySlotConfigOverrides & {
  id: string
  channel: RelayProviderChannelId
  label: string
  maskedKey: string
  createdAt: number
  updatedAt: number
  lastTestedAt?: number
  lastTestOk?: boolean
  lastTestLatencyMs?: number
  lastTestMessage?: string
}

export type RelayChannelPublicState = {
  channel: RelayProviderChannelId
  label: string
  description: string
  activeSlotId: string | null
  effectiveSlotId: string | null
  effectiveSource: 'override' | 'none'
  effectiveMaskedKey: string | null
  hasEffectiveKey: boolean
  officialBaseUrl: string
  officialPathSuffix: string
  agentIds: readonly string[]
  slots: RelayKeySlotPublic[]
}

export type RelayKeysPublicState = {
  lockedOrigin: string
  lockedHost: string
  brandName: string
  encryptionAvailable: boolean
  hasAnyKey: boolean
  channels: Record<RelayProviderChannelId, RelayChannelPublicState>
}

export type UpsertRelayKeySlotInput = {
  id?: string
  channel: RelayProviderChannelId
  label: string
  apiKey?: string
  activate?: boolean
  defaultModel?: string | null
  contextWindow?: number | null
  maxOutputTokens?: number | null
  reasoningEffort?: RelayReasoningEffort | null
  note?: string | null
  website?: string | null
  codexModels?: RelayCodexModel[] | null
}

export type LocalAgentConfigSnapshot = {
  agentId: 'claude' | 'codex' | 'antigravity' | 'gemini' | 'grok' | 'opencode'
  channel: RelayProviderChannelId
  configured: boolean
  maskedKey: string | null
  canImportKey: boolean
  detectedBaseUrl: string | null
  pointsToLockedRelay: boolean
  detectedModel: string | null
  detectedContextWindow: number | null
  detectedReasoningEffort: string | null
  sources: string[]
}

export type LocalApiInspectionReport = {
  checkedAt: number
  agents: LocalAgentConfigSnapshot[]
}

export type ImportLocalKeyInput = {
  agentId: LocalAgentConfigSnapshot['agentId']
  targetChannel: RelayProviderChannelId
  label?: string
}

export type RelayConnectionTestInput = {
  channel: RelayProviderChannelId
  slotId?: string
  rawApiKey?: string
}

export type RelayModelListInput = {
  channel: RelayProviderChannelId
  slotId?: string
  rawApiKey?: string
}

export type RelayConnectionTestResult = {
  ok: boolean
  statusCode: number | null
  latencyMs: number
  endpoint: string
  message: string
  checkedAt: number
}
