import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { z } from 'zod'
import {
  mapRelayProviderChannels,
  RELAY_CHANNEL_IDS,
  RELAY_PROVIDER_CHANNEL_IDS,
  type RelayChannelId
} from '../../shared/relay-keys/relay-endpoint-config'
import type { UpsertRelayKeySlotInput } from '../../shared/relay-keys/relay-keys-types'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import { getSecretStore } from '../../shared/secure-storage/secret-store'
import {
  hardenCredentialFile,
  inCredentialFileOrder,
  stageCredentialFile
} from '../credentials/credential-file-io'

const ENVELOPE_PREFIX = 'kvax-relay-keys:v1:'

const relayKeysStateSchema = lazyZodSchema(() =>
  z.object({
    version: z.literal(1),
    globalActiveSlotId: z.string().nullable(),
    channels: z.record(
      z.enum(RELAY_PROVIDER_CHANNEL_IDS),
      z.object({
        mode: z.enum(['inherit-global', 'override']),
        activeSlotId: z.string().nullable()
      })
    ),
    slots: z.array(
      z.object({
        id: z.string().min(1),
        channel: z.enum(RELAY_CHANNEL_IDS),
        label: z.string().min(1),
        apiKey: z.string().min(1),
        defaultModel: z.string().min(1).optional(),
        contextWindow: z.number().int().positive().max(10_000_000).optional(),
        maxOutputTokens: z.number().int().positive().max(2_000_000).optional(),
        reasoningEffort: z.enum(['low', 'medium', 'high', 'xhigh']).optional(),
        note: z.string().max(200).optional(),
        createdAt: z.number(),
        updatedAt: z.number(),
        lastTestedAt: z.number().optional(),
        lastTestOk: z.boolean().optional(),
        lastTestLatencyMs: z.number().optional(),
        lastTestMessage: z.string().optional()
      })
    )
  })
)

export type RelayKeysStoredState = z.infer<typeof relayKeysStateSchema>
export type StoredRelayKeySlot = RelayKeysStoredState['slots'][number]

export function findSlot(state: RelayKeysStoredState, channel: RelayChannelId, id: string | null) {
  return state.slots.find((slot) => slot.channel === channel && slot.id === id)
}

export function getActiveSlotId(
  state: RelayKeysStoredState,
  channel: RelayChannelId
): string | null {
  return channel === 'global' ? state.globalActiveSlotId : state.channels[channel].activeSlotId
}

export function updateActiveSlot(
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

export function resolveEffectiveSlot(state: RelayKeysStoredState, channel: RelayChannelId) {
  const source =
    channel === 'global' || state.channels[channel].mode === 'inherit-global' ? 'global' : channel
  return findSlot(state, source, getActiveSlotId(state, source))
}

export function saveRelayKeySlot(
  state: RelayKeysStoredState,
  input: UpsertRelayKeySlotInput
): void {
  const { id, channel, label, apiKey, activate } = input
  const index = state.slots.findIndex((entry) => entry.id === id && entry.channel === channel)
  const existing = state.slots[index]
  if (id !== undefined && !existing) {
    throw new Error('Relay key slot was not found in this channel')
  }
  const key = apiKey ?? existing?.apiKey
  if (!key) {
    throw new Error('An API key is required for a new slot')
  }

  const now = Date.now()
  const slot: StoredRelayKeySlot = {
    ...existing,
    id: id ?? randomUUID(),
    channel,
    label,
    apiKey: key,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now
  }
  if (existing && key !== existing.apiKey) {
    delete slot.lastTestedAt
    delete slot.lastTestOk
    delete slot.lastTestLatencyMs
    delete slot.lastTestMessage
  }
  const fields = [
    'defaultModel',
    'contextWindow',
    'maxOutputTokens',
    'reasoningEffort',
    'note'
  ] as const
  for (const field of fields) {
    const value = input[field]
    if (value === null || value === '') {
      delete slot[field]
    } else if (value !== undefined) {
      Object.assign(slot, { [field]: value })
    }
  }
  if (existing) {
    state.slots[index] = slot
  } else {
    state.slots.push(slot)
  }
  if (activate) {
    updateActiveSlot(state, channel, slot.id)
  }
}

function createDefaultState(): RelayKeysStoredState {
  return {
    version: 1,
    globalActiveSlotId: null,
    channels: mapRelayProviderChannels(() => ({ mode: 'inherit-global', activeSlotId: null })),
    slots: []
  }
}

function getRelayKeysPath(): string {
  return join(homedir(), '.axiom-agent', 'relay-keys.enc')
}

async function readEnvelope(path: string, harden = false): Promise<string | null> {
  try {
    const envelope = await readFile(path, 'utf8')
    if (harden) {
      await hardenCredentialFile(path)
    }
    return envelope
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null
    }
    throw new Error('Relay key file could not be read')
  }
}

function decodeEnvelope(envelope: string): RelayKeysStoredState {
  const store = getSecretStore()
  if (!store.isEncryptionAvailable()) {
    throw new Error('Relay key storage encryption is unavailable')
  }
  if (!envelope.startsWith(ENVELOPE_PREFIX)) {
    throw new Error('Relay key file has an unsupported format')
  }
  try {
    const cipher = Buffer.from(envelope.slice(ENVELOPE_PREFIX.length), 'base64')
    const state: unknown = JSON.parse(store.decryptString(cipher))
    return relayKeysStateSchema.parse(state)
  } catch {
    throw new Error('Relay key file could not be decrypted or decoded')
  }
}

async function readState(path: string): Promise<RelayKeysStoredState> {
  const primaryEnvelope = await readEnvelope(path, true)
  if (primaryEnvelope !== null) {
    return decodeEnvelope(primaryEnvelope)
  }
  // Legacy ~/.kvax-agent envelopes are bound to the old userData safeStorage key; ignore if undecryptable.
  const legacyEnvelope = await readEnvelope(join(homedir(), '.kvax-agent', 'kvax-relay-keys.enc'))
  if (legacyEnvelope === null) {
    return createDefaultState()
  }
  try {
    return decodeEnvelope(legacyEnvelope)
  } catch {
    return createDefaultState()
  }
}

export function readRelayKeysState(): Promise<RelayKeysStoredState> {
  const path = getRelayKeysPath()
  return inCredentialFileOrder(path, () => readState(path))
}

export function updateRelayKeysState(
  update: (state: RelayKeysStoredState) => boolean
): Promise<{ state: RelayKeysStoredState; changed: boolean }> {
  const path = getRelayKeysPath()
  return inCredentialFileOrder(path, async () => {
    const state = await readState(path)
    const changed = update(state)
    if (changed) {
      const store = getSecretStore()
      if (!store.isEncryptionAvailable()) {
        throw new Error('Relay key storage encryption is unavailable')
      }
      try {
        const encrypted = store.encryptString(JSON.stringify(state))
        await stageCredentialFile(path, `${ENVELOPE_PREFIX}${encrypted.toString('base64')}`, {
          createDirectory: true,
          durable: true
        })
      } catch {
        throw new Error('Relay key file could not be saved')
      }
    }
    return { state, changed }
  })
}
