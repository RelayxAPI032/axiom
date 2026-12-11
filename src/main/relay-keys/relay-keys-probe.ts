import { z } from 'zod'
import {
  RELAY_CHANNEL_ENDPOINTS,
  RELAY_CHANNEL_IDS,
  RELAY_PROVIDER_CHANNEL_IDS,
  normalizeRelayModelOverride,
  type ImportLocalKeyInput,
  type RelayChannelEndpointSpec,
  type RelayChannelId,
  type RelayChannelMode,
  type RelayConnectionTestInput,
  type RelayConnectionTestResult,
  type RelayProviderChannelId,
  type UpsertRelayKeySlotInput
} from '../../shared/relay-keys'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import {
  findSlot,
  readRelayKeysState,
  resolveEffectiveSlot,
  type RelayKeysStoredState
} from './relay-keys-store'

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
    activate: z.boolean().optional(),
    defaultModel: z
      .string()
      .trim()
      .refine((model) => model === '' || normalizeRelayModelOverride(model) !== undefined)
      .nullish(),
    contextWindow: z.number().int().positive().max(10_000_000).nullish(),
    maxOutputTokens: z.number().int().positive().max(2_000_000).nullish(),
    reasoningEffort: z.enum(['low', 'medium', 'high', 'xhigh']).nullish(),
    note: z.string().trim().max(200).nullish()
  })
)

const importSchema = lazyZodSchema(() =>
  z.object({
    agentId: z.enum(['claude', 'codex', 'antigravity', 'gemini', 'grok', 'opencode']),
    targetChannel: channelSchema,
    label: z.string().trim().min(1).optional()
  })
)

const testSchema = lazyZodSchema(() =>
  z.object({
    channel: channelSchema,
    slotId: slotIdSchema.optional(),
    rawApiKey: apiKeySchema.optional()
  })
)

function parseInput<S extends z.ZodType>(schema: S, input: unknown, message: string): z.output<S> {
  const result = schema.safeParse(input)
  if (!result.success) {
    throw new Error(message)
  }
  return result.data
}

export function parseRelayChannel(input: unknown): RelayChannelId {
  return parseInput(channelSchema, input, 'Invalid relay channel')
}

export function parseRelayProviderChannel(input: unknown): RelayProviderChannelId {
  return parseInput(providerChannelSchema, input, 'Invalid relay provider channel')
}

export function parseRelayChannelMode(input: unknown): RelayChannelMode {
  return parseInput(modeSchema, input, 'Invalid relay channel mode')
}

export function parseRelaySlotId(input: unknown): string {
  return parseInput(slotIdSchema, input, 'Invalid relay key slot ID')
}

export function parseUpsertRelayKeySlotInput(input: unknown): UpsertRelayKeySlotInput {
  return parseInput(upsertSchema, input, 'Invalid relay key slot')
}

export function parseImportLocalKeyInput(input: unknown): ImportLocalKeyInput {
  return parseInput(importSchema, input, 'Invalid local key import')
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

export async function testRelayConnection(
  input: RelayConnectionTestInput,
  updateState: (update: (state: RelayKeysStoredState) => boolean) => Promise<unknown>
): Promise<RelayConnectionTestResult> {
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
    await updateState((current) => {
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
