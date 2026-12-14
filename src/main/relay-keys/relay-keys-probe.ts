import { z } from 'zod'
import {
  RELAY_CHANNEL_ENDPOINTS,
  RELAY_CHANNEL_IDS,
  type ImportLocalKeyInput,
  type RelayChannelEndpointSpec,
  type RelayChannelId,
  type RelayConnectionTestInput,
  type RelayConnectionTestResult,
  type RelayModelListInput,
  type UpsertRelayKeySlotInput
} from '../../shared/relay-keys'
import {
  MAX_RELAY_MODELS,
  relayModelNameSchema,
  relaySlotConfigSchema
} from '../../shared/relay-keys/relay-keys-validation'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import {
  findSlot,
  readRelayKeysState,
  resolveEffectiveSlot,
  type RelayKeysStoredState
} from './relay-keys-store'

const channelSchema = lazyZodSchema(() => z.enum(RELAY_CHANNEL_IDS))
const slotIdSchema = lazyZodSchema(() => z.string().min(1))
const apiKeySchema = lazyZodSchema(() =>
  z
    .string()
    .trim()
    .max(8192)
    .regex(/^[!-~]+$/)
)

const upsertSchema = lazyZodSchema(() =>
  z.object({
    id: slotIdSchema.optional(),
    channel: channelSchema,
    label: z.string().trim().min(1),
    apiKey: apiKeySchema.optional(),
    activate: z.boolean().optional(),
    defaultModel: z.union([relayModelNameSchema, z.literal('')]).nullish(),
    contextWindow: relaySlotConfigSchema.shape.contextWindow.nullable(),
    maxOutputTokens: relaySlotConfigSchema.shape.maxOutputTokens.nullable(),
    reasoningEffort: relaySlotConfigSchema.shape.reasoningEffort.nullable(),
    note: relaySlotConfigSchema.shape.note.nullable(),
    website: z.union([relaySlotConfigSchema.shape.website, z.literal('')]).nullable(),
    codexModels: relaySlotConfigSchema.shape.codexModels.nullable()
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
  const endpoint = RELAY_CHANNEL_ENDPOINTS[channel]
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

export async function listRelayModels(input: RelayModelListInput): Promise<string[]> {
  const { channel, slotId, rawApiKey } = parseInput(
    testSchema,
    input,
    'Invalid relay model list request'
  )
  let apiKey = rawApiKey
  if (slotId !== undefined || !apiKey) {
    const state = await readRelayKeysState()
    const slot =
      slotId === undefined ? resolveEffectiveSlot(state, channel) : findSlot(state, channel, slotId)
    if (!slot) {
      throw new Error(
        slotId === undefined
          ? 'An API key is required to load models'
          : 'Relay key slot was not found in this channel'
      )
    }
    if (rawApiKey !== undefined && rawApiKey !== slot.apiKey) {
      throw new Error('Use an unsaved API key without a slot ID')
    }
    apiKey = slot.apiKey
  }
  const endpoint = RELAY_CHANNEL_ENDPOINTS[channel]
  const signal = AbortSignal.timeout(8000)
  let response: Response
  try {
    response = await fetch(endpoint.probeUrl, {
      method: 'GET',
      headers: probeHeaders(endpoint.probeAuthStyle, apiKey),
      redirect: 'manual',
      signal
    })
  } catch {
    throw new Error(signal.aborted ? 'The relay request timed out.' : 'Could not reach the relay.')
  }
  if (!response.ok) {
    void response.body?.cancel().catch(() => {})
    throw new Error(
      response.status >= 300 && response.status < 400
        ? 'The relay returned a redirect.'
        : response.status === 401 || response.status === 403
          ? 'The relay rejected the API key.'
          : `The relay returned HTTP ${response.status}.`
    )
  }
  const payload = await readModelListPayload(response, signal)
  const entries =
    typeof payload === 'object' && payload !== null && 'data' in payload
      ? payload.data
      : typeof payload === 'object' && payload !== null && 'models' in payload
        ? payload.models
        : null
  if (!Array.isArray(entries) || entries.length > MAX_RELAY_MODELS) {
    throw new Error('The relay returned an invalid model list.')
  }
  return [
    ...new Set(
      entries.flatMap((entry) => {
        if (!entry || typeof entry !== 'object') {
          return []
        }
        const id = 'id' in entry ? entry.id : 'name' in entry ? entry.name : null
        const parsed = relayModelNameSchema.safeParse(id)
        return parsed.success ? [parsed.data] : []
      })
    )
  ].sort((left, right) => left.localeCompare(right))
}

async function readModelListPayload(response: Response, signal: AbortSignal): Promise<unknown> {
  const maximumBytes = 1024 * 1024
  const length = Number(response.headers.get('content-length'))
  if (length > maximumBytes || !response.body) {
    void response.body?.cancel().catch(() => {})
    throw new Error('The relay returned an invalid model list.')
  }
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) {
        break
      }
      size += value.byteLength
      if (size > maximumBytes) {
        throw new Error('Model list exceeds the response limit')
      }
      chunks.push(value)
    }
    return JSON.parse(Buffer.concat(chunks, size).toString('utf8'))
  } catch {
    throw new Error(
      signal.aborted ? 'The relay request timed out.' : 'The relay returned an invalid model list.'
    )
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}
