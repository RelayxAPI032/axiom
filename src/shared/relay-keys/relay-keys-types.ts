import type { RelayChannelId, RelayProviderChannelId } from './relay-endpoint-config'

export type RelayChannelMode = 'inherit-global' | 'override'

export type RelayKeySlotPublic = {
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
