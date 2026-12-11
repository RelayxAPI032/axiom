import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import {
  LOCKED_RELAY_HOST,
  LOCKED_RELAY_ORIGIN,
  RELAY_BRAND_NAME,
  RELAY_CHANNEL_ENDPOINTS,
  RELAY_CHANNEL_IDS,
  RELAY_PROVIDER_CHANNEL_IDS,
  buildRelayEnvForAgent,
  buildRelayTerminalShellEnv,
  mapRelayProviderChannels,
  maskRelayApiKey,
  resolveRelayChannelForAgent,
  type RelayChannelEndpointSpec,
  type RelayChannelId,
  type RelayChannelMode,
  type RelayChannelPublicState,
  type RelayConnectionTestInput,
  type RelayConnectionTestResult,
  type RelayKeySlotPublic,
  type RelayKeysPublicState,
  type RelayProviderChannelId,
  type UpsertRelayKeySlotInput
} from '../../shared/relay-keys'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import { getSecretStore } from '../../shared/secure-storage/secret-store'
import {
  readRelayKeysState,
  updateRelayKeysState,
  type RelayKeysStoredState,
  type StoredRelayKeySlot
} from './relay-keys-store'
import {
  ensureManagedAntigravityRelayConfig,
  ensureManagedCodexRelayConfig
} from './relay-managed-cli-configs'

const channelSchema = lazyZodSchema(() => z.enum(RELAY_CHANNEL_IDS))
const providerChannelSchema = lazyZodSchema(() => z.enum(RELAY_PROVIDER_CHANNEL_IDS))
const modeSchema = lazyZodSchema(() => z.enum(['inherit-global', 'override']))
const slotIdSchema = lazyZodSchema(() => z.string().min(1))
const apiKeySchema = lazyZodSchema(() =>
  z
    .string()
    .trim()
    .regex(/^[!-~]+$/)
)

const upsertSchema = lazyZodSchema(() =>
  z.object({
    id: slotIdSchema.optional(),
    channel: channelSchema,
    label: z.string().trim().min(1),
    apiKey: apiKeySchema.optional(),
    activate: z.boolean().optional()
  })
)

const testSchema = lazyZodSchema(() =>
  z.object({
    channel: channelSchema,
    slotId: slotIdSchema.optional(),
    rawApiKey: apiKeySchema.optional()
  })
)

function parseInput<T>(schema: z.ZodType<T>, input: unknown, message: string): T {
  const result = schema.safeParse(input)
  if (!result.success) {
    throw new Error(message)
  }
  return result.data
}

function findSlot(state: RelayKeysStoredState, channel: RelayChannelId, id: string | null) {
  return state.slots.find((slot) => slot.channel === channel && slot.id === id)
}

function getActiveSlotId(state: RelayKeysStoredState, channel: RelayChannelId): string | null {
  return channel === 'global' ? state.globalActiveSlotId : state.channels[channel].activeSlotId
}

function updateActiveSlot(
  state: RelayKeysStoredState,
  channel: RelayChannelId,
  id: string | null
): void {
  if (channel === 'global') {
    state.globalActiveSlotId = id
  } else {
    state.channels[channel].activeSlotId = id
  }
}

function resolveEffectiveSlot(state: RelayKeysStoredState, channel: RelayChannelId) {
  const source =
    channel === 'global' || state.channels[channel].mode === 'inherit-global' ? 'global' : channel
  return findSlot(state, source, getActiveSlotId(state, source))
}

function toPublicSlot({ apiKey, ...metadata }: StoredRelayKeySlot): RelayKeySlotPublic {
  return { ...metadata, maskedKey: maskRelayApiKey(apiKey) }
}

function toPublicState(state: RelayKeysStoredState): RelayKeysPublicState {
  const slots = state.slots.map(toPublicSlot)
  return {
    lockedOrigin: LOCKED_RELAY_ORIGIN,
    lockedHost: LOCKED_RELAY_HOST,
    brandName: RELAY_BRAND_NAME,
    encryptionAvailable: getSecretStore().isEncryptionAvailable(),
    hasAnyKey: state.slots.length > 0,
    globalActiveSlotId: state.globalActiveSlotId,
    globalSlots: slots.filter((slot) => slot.channel === 'global'),
    channels: mapRelayProviderChannels<RelayChannelPublicState>((channel) => {
      const { label, description, officialBaseUrl, officialPathSuffix, agentIds } =
        RELAY_CHANNEL_ENDPOINTS[channel]
      const { mode, activeSlotId } = state.channels[channel]
      const effective = resolveEffectiveSlot(state, channel)
      return {
        channel,
        label,
        description,
        mode,
        activeSlotId,
        effectiveSlotId: effective?.id ?? null,
        effectiveSource: effective
          ? effective.channel === 'global'
            ? 'global'
            : 'override'
          : 'none',
        effectiveMaskedKey: effective ? maskRelayApiKey(effective.apiKey) : null,
        hasEffectiveKey: Boolean(effective),
        officialBaseUrl,
        officialPathSuffix,
        agentIds,
        slots: slots.filter((slot) => slot.channel === channel)
      }
    })
  }
}

function probeHeaders(
  style: RelayChannelEndpointSpec['probeAuthStyle'],
  key: string
): Record<string, string> {
  if (style === 'anthropic') {
    return { 'x-api-key': key, 'anthropic-version': '2023-06-01' }
  }
  if (style === 'google') {
    return { 'x-goog-api-key': key }
  }
  return { Authorization: `Bearer ${key}` }
}

async function probeRelay(
  { probeUrl, probeAuthStyle }: RelayChannelEndpointSpec,
  key: string | null
): Promise<RelayConnectionTestResult> {
  const started = performance.now()
  function finish(
    ok: boolean,
    statusCode: number | null,
    message: string
  ): RelayConnectionTestResult {
    return {
      ok,
      statusCode,
      latencyMs: Math.round(performance.now() - started),
      endpoint: probeUrl,
      message,
      checkedAt: Date.now()
    }
  }
  if (!key) {
    return finish(false, null, 'An API key is required for this channel.')
  }

  const signal = AbortSignal.timeout(8000)
  async function request(headers: Record<string, string>) {
    const response = await fetch(probeUrl, { method: 'GET', headers, redirect: 'manual', signal })
    void response.body?.cancel().catch(() => {})
    return response
  }

  try {
    let response = await request(probeHeaders(probeAuthStyle, key))
    if (probeAuthStyle === 'anthropic' && (response.status === 401 || response.status === 403)) {
      response = await request({
        ...probeHeaders('bearer', key),
        'anthropic-version': '2023-06-01'
      })
    }
    if (response.ok) {
      return finish(true, response.status, 'Connected to the relay.')
    }
    if (response.status >= 300 && response.status < 400) {
      return finish(false, response.status, 'The relay returned a redirect.')
    }
    if (response.status === 401 || response.status === 403) {
      return finish(false, response.status, 'The relay rejected the API key.')
    }
    return finish(false, response.status, `The relay returned HTTP ${response.status}.`)
  } catch {
    return finish(
      false,
      null,
      signal.aborted ? 'The relay request timed out.' : 'Could not reach the relay.'
    )
  }
}

type RelayAgentLaunch = {
  channel: RelayProviderChannelId
  apiKey: string | null
  baseUrl: string
  env: Record<string, string>
  managedCodexHome?: string
  managedAntigravityDir?: string
}

class RelayKeysService {
  private readonly listeners = new Set<(state: RelayKeysPublicState) => void>()

  async getPublicState(): Promise<RelayKeysPublicState> {
    return toPublicState(await readRelayKeysState())
  }

  async resolveActiveKeyForChannel(channel: RelayProviderChannelId): Promise<string | null> {
    return resolveEffectiveSlot(await readRelayKeysState(), channel)?.apiKey ?? null
  }

  async resolveEffectiveKeysByChannel(): Promise<Record<RelayProviderChannelId, string | null>> {
    const state = await readRelayKeysState()
    return mapRelayProviderChannels(
      (channel) => resolveEffectiveSlot(state, channel)?.apiKey ?? null
    )
  }

  async resolveAgentRelayLaunch(agent: string): Promise<RelayAgentLaunch> {
    const channel = resolveRelayChannelForAgent(agent)
    const apiKey = await this.resolveActiveKeyForChannel(channel)
    const baseUrl = RELAY_CHANNEL_ENDPOINTS[channel].officialBaseUrl
    if (channel === 'codex') {
      const { codexHome, env } = await ensureManagedCodexRelayConfig(apiKey)
      return { channel, apiKey, baseUrl, env, managedCodexHome: codexHome }
    }
    if (channel === 'antigravity') {
      const { geminiDir, env } = await ensureManagedAntigravityRelayConfig(apiKey)
      return { channel, apiKey, baseUrl, env, managedAntigravityDir: geminiDir }
    }
    return { channel, apiKey, baseUrl, env: buildRelayEnvForAgent(agent, apiKey) }
  }

  async getTerminalShellInjectionEnv(): Promise<Record<string, string>> {
    return buildRelayTerminalShellEnv(await this.resolveEffectiveKeysByChannel())
  }

  async upsertSlot(input: UpsertRelayKeySlotInput): Promise<RelayKeysPublicState> {
    const { id, channel, label, apiKey, activate } = parseInput(
      upsertSchema,
      input,
      'Invalid relay key slot'
    )
    return this.updateState((state) => {
      const now = Date.now()
      let slot: StoredRelayKeySlot
      if (id !== undefined) {
        const index = state.slots.findIndex((entry) => entry.id === id && entry.channel === channel)
        const existing = state.slots[index]
        if (!existing) {
          throw new Error('Relay key slot was not found in this channel')
        }
        slot = { ...existing, label, updatedAt: now }
        if (apiKey !== undefined && apiKey !== existing.apiKey) {
          slot = { id, channel, label, apiKey, createdAt: existing.createdAt, updatedAt: now }
        }
        state.slots[index] = slot
      } else {
        if (!apiKey) {
          throw new Error('An API key is required for a new slot')
        }
        slot = { id: randomUUID(), channel, label, apiKey, createdAt: now, updatedAt: now }
        state.slots.push(slot)
      }
      if (activate) {
        updateActiveSlot(state, channel, slot.id)
      }
      return true
    })
  }

  async deleteSlot(slotId: string): Promise<RelayKeysPublicState> {
    const id = parseInput(slotIdSchema, slotId, 'Invalid relay key slot ID')
    return this.updateState((state) => {
      const slot = state.slots.find((entry) => entry.id === id)
      if (!slot) {
        return false
      }
      state.slots = state.slots.filter((entry) => entry.id !== id)
      if (getActiveSlotId(state, slot.channel) === id) {
        updateActiveSlot(state, slot.channel, null)
      }
      return true
    })
  }

  async setActiveSlot(
    channel: RelayChannelId,
    slotId: string | null
  ): Promise<RelayKeysPublicState> {
    const validatedChannel = parseInput(channelSchema, channel, 'Invalid relay channel')
    const id =
      slotId === null ? null : parseInput(slotIdSchema, slotId, 'Invalid relay key slot ID')
    return this.updateState((state) => {
      if (id !== null && !findSlot(state, validatedChannel, id)) {
        throw new Error('Relay key slot was not found in this channel')
      }
      if (getActiveSlotId(state, validatedChannel) === id) {
        return false
      }
      updateActiveSlot(state, validatedChannel, id)
      return true
    })
  }

  async setChannelMode(
    channel: RelayProviderChannelId,
    mode: RelayChannelMode
  ): Promise<RelayKeysPublicState> {
    const validatedChannel = parseInput(
      providerChannelSchema,
      channel,
      'Invalid relay provider channel'
    )
    const validatedMode = parseInput(modeSchema, mode, 'Invalid relay channel mode')
    return this.updateState((state) => {
      const settings = state.channels[validatedChannel]
      if (settings.mode === validatedMode) {
        return false
      }
      settings.mode = validatedMode
      return true
    })
  }

  async testConnection(input: RelayConnectionTestInput): Promise<RelayConnectionTestResult> {
    const { channel, slotId, rawApiKey } = parseInput(
      testSchema,
      input,
      'Invalid relay connection test'
    )
    const endpoint = RELAY_CHANNEL_ENDPOINTS[channel === 'global' ? 'codex' : channel]
    if (slotId === undefined && rawApiKey !== undefined) {
      return probeRelay(endpoint, rawApiKey)
    }

    const state = await readRelayKeysState()
    const slot =
      slotId === undefined ? resolveEffectiveSlot(state, channel) : findSlot(state, channel, slotId)
    if (slotId !== undefined && !slot) {
      throw new Error('Relay key slot was not found in this channel')
    }
    if (rawApiKey !== undefined && rawApiKey !== slot?.apiKey) {
      throw new Error('Use an unsaved API key without a slot ID')
    }
    const result = await probeRelay(endpoint, slot?.apiKey ?? null)
    if (slotId !== undefined && slot) {
      await this.updateState((current) => {
        const currentSlot = findSlot(current, channel, slotId)
        // The probe may finish after the slot was deleted or its key was replaced.
        if (!currentSlot || currentSlot.apiKey !== slot.apiKey) {
          return false
        }
        currentSlot.lastTestedAt = result.checkedAt
        currentSlot.lastTestOk = result.ok
        currentSlot.lastTestLatencyMs = result.latencyMs
        currentSlot.lastTestMessage = result.message
        return true
      })
    }
    return result
  }

  onChanged(listener: (state: RelayKeysPublicState) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private async updateState(
    update: (state: RelayKeysStoredState) => boolean
  ): Promise<RelayKeysPublicState> {
    const { state, changed } = await updateRelayKeysState(update)
    const publicState = toPublicState(state)
    if (changed) {
      for (const listener of this.listeners) {
        try {
          listener(publicState)
        } catch {
          console.warn('[relay-keys] Could not notify a state listener')
        }
      }
    }
    return publicState
  }
}

let service: RelayKeysService | undefined

export function getRelayKeysService(): RelayKeysService {
  return (service ??= new RelayKeysService())
}
