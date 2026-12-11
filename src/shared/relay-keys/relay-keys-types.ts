import type { RelayChannelId, RelayProviderChannelId } from './relay-endpoint-config'

export type RelayChannelMode = 'inherit-global' | 'override'

export type RelayReasoningEffort = 'low' | 'medium' | 'high' | 'xhigh'

export type RelaySlotConfigOverrides = {
  defaultModel?: string
  contextWindow?: number
  maxOutputTokens?: number
  reasoningEffort?: RelayReasoningEffort
  note?: string
}

export type RelayKeySlotPublic = RelaySlotConfigOverrides & {
  id: string
  channel: RelayChannelId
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
  mode: RelayChannelMode
  activeSlotId: string | null
  effectiveSlotId: string | null
  effectiveSource: 'override' | 'global' | 'none'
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
  globalActiveSlotId: string | null
  globalSlots: RelayKeySlotPublic[]
  channels: Record<RelayProviderChannelId, RelayChannelPublicState>
}

export type UpsertRelayKeySlotInput = {
  id?: string
  channel: RelayChannelId
  label: string
  apiKey?: string
  activate?: boolean
  defaultModel?: string | null
  contextWindow?: number | null
  maxOutputTokens?: number | null
  reasoningEffort?: RelayReasoningEffort | null
  note?: string | null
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
  targetChannel: RelayChannelId
  label?: string
}

export type RelayConnectionTestInput = {
  channel: RelayChannelId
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
