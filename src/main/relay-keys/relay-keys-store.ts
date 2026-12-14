import { randomUUID } from 'node:crypto'
import { link, readFile, unlink } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import {
  mapRelayProviderChannels,
  type RelayProviderChannelId
} from '../../shared/relay-keys/relay-endpoint-config'
import type { UpsertRelayKeySlotInput } from '../../shared/relay-keys/relay-keys-types'
import {
  migrateRelayKeysState,
  relayKeysStateSchema,
  type RelayKeysStoredState,
  type StoredRelayKeySlot
} from '../../shared/relay-keys/relay-keys-state'
import { getSecretStore } from '../../shared/secure-storage/secret-store'
import { bestEffortFsyncDirectory } from '../../shared/secure-storage/secure-file-async-write'
import {
  hardenCredentialFile,
  inCredentialFileOrder,
  stageCredentialFile
} from '../credentials/credential-file-io'

const ENVELOPE_PREFIX = 'kvax-relay-keys:v1:'

export { migrateRelayKeysState }
export type { RelayKeysStoredState, StoredRelayKeySlot }

export function findSlot(
  state: RelayKeysStoredState,
  channel: RelayProviderChannelId,
  id: string | null
) {
  return state.slots.find((slot) => slot.channel === channel && slot.id === id)
}

export function getActiveSlotId(
  state: RelayKeysStoredState,
  channel: RelayProviderChannelId
): string | null {
  return state.channels[channel].activeSlotId
}

export function updateActiveSlot(
  state: RelayKeysStoredState,
  channel: RelayProviderChannelId,
  id: string | null
): void {
  state.channels[channel].activeSlotId = id
}

export function resolveEffectiveSlot(state: RelayKeysStoredState, channel: RelayProviderChannelId) {
  return findSlot(state, channel, getActiveSlotId(state, channel))
}

export function saveRelayKeySlot(
  state: RelayKeysStoredState,
  input: UpsertRelayKeySlotInput
): string {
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
    'note',
    'website',
    'codexModels'
  ] as const
  for (const field of fields) {
    const value = input[field]
    if (value === null || value === '') {
      delete slot[field]
    } else if (value !== undefined) {
      Object.assign(slot, { [field]: value })
    }
  }
  if (channel === 'codex' && input.codexModels !== undefined) {
    for (const field of ['defaultModel', 'contextWindow', 'reasoningEffort'] as const) {
      if (input[field] === undefined) {
        delete slot[field]
      }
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
  return slot.id
}

function createDefaultState(): RelayKeysStoredState {
  return {
    version: 2,
    codexConfigAppliedRevision: null,
    channels: mapRelayProviderChannels(() => ({ activeSlotId: null })),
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

type LoadedRelayKeysState = {
  state: RelayKeysStoredState
  migrated: boolean
  legacyEnvelope?: string
}

function decodeEnvelope(envelope: string): LoadedRelayKeysState {
  const store = getSecretStore()
  if (!store.isEncryptionAvailable()) {
    throw new Error('Relay key storage encryption is unavailable')
  }
  if (!envelope.startsWith(ENVELOPE_PREFIX)) {
    throw new Error('Relay key file has an unsupported format')
  }
  try {
    const cipher = Buffer.from(envelope.slice(ENVELOPE_PREFIX.length), 'base64')
    const decoded: unknown = JSON.parse(store.decryptString(cipher))
    const current = relayKeysStateSchema.safeParse(decoded)
    if (current.success) {
      return { state: current.data, migrated: false }
    }
    return { state: migrateRelayKeysState(decoded), migrated: true, legacyEnvelope: envelope }
  } catch {
    throw new Error('Relay key file could not be decrypted or decoded')
  }
}

async function readState(path: string): Promise<LoadedRelayKeysState> {
  const primaryEnvelope = await readEnvelope(path, true)
  if (primaryEnvelope !== null) {
    return decodeEnvelope(primaryEnvelope)
  }
  // Legacy ~/.kvax-agent envelopes are bound to the old userData safeStorage key; ignore if undecryptable.
  const legacyEnvelope = await readEnvelope(join(homedir(), '.kvax-agent', 'kvax-relay-keys.enc'))
  if (legacyEnvelope === null) {
    return { state: createDefaultState(), migrated: false }
  }
  try {
    return { ...decodeEnvelope(legacyEnvelope), migrated: true }
  } catch {
    return { state: createDefaultState(), migrated: false }
  }
}

async function preserveLegacyEnvelope(path: string, envelope: string | undefined): Promise<void> {
  if (envelope === undefined) {
    return
  }
  const backupPath = `${path}.legacy-v1.bak`
  const stagedPath = `${backupPath}.${randomUUID()}.tmp`
  try {
    await stageCredentialFile(stagedPath, envelope, { createDirectory: true, durable: true })
    await link(stagedPath, backupPath)
    await hardenCredentialFile(backupPath)
    await bestEffortFsyncDirectory(dirname(path))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
      throw new Error('Legacy relay keys could not be backed up')
    }
  } finally {
    await unlink(stagedPath).catch(() => {})
  }
}

async function writeState(path: string, state: RelayKeysStoredState): Promise<void> {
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

export function readRelayKeysState(): Promise<RelayKeysStoredState> {
  const path = getRelayKeysPath()
  return inCredentialFileOrder(path, async () => {
    const loaded = await readState(path)
    if (loaded.migrated) {
      await preserveLegacyEnvelope(path, loaded.legacyEnvelope)
      await writeState(path, loaded.state)
    }
    return loaded.state
  })
}

export function updateRelayKeysState(
  update: (state: RelayKeysStoredState) => boolean | Promise<boolean>
): Promise<{ state: RelayKeysStoredState; changed: boolean }> {
  const path = getRelayKeysPath()
  return inCredentialFileOrder(path, async () => {
    const loaded = await readState(path)
    const state = loaded.state
    const changed = await update(state)
    if (changed || loaded.migrated) {
      await preserveLegacyEnvelope(path, loaded.legacyEnvelope)
      await writeState(path, state)
    }
    return { state, changed: changed || loaded.migrated }
  })
}
