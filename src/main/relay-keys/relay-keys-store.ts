import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { z } from 'zod'
import {
  mapRelayProviderChannels,
  RELAY_CHANNEL_IDS,
  RELAY_PROVIDER_CHANNEL_IDS
} from '../../shared/relay-keys/relay-endpoint-config'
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

function createDefaultState(): RelayKeysStoredState {
  return {
    version: 1,
    globalActiveSlotId: null,
    channels: mapRelayProviderChannels(() => ({ mode: 'inherit-global', activeSlotId: null })),
    slots: []
  }
}

function getRelayKeysPath(): string {
  return join(homedir(), '.kvax-agent', 'kvax-relay-keys.enc')
}

async function readState(path: string): Promise<RelayKeysStoredState> {
  let envelope: string
  try {
    envelope = await readFile(path, 'utf8')
    await hardenCredentialFile(path)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return createDefaultState()
    }
    throw new Error('Relay key file could not be read')
  }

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
