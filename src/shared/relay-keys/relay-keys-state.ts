import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'
import { mapRelayProviderChannels, RELAY_PROVIDER_CHANNEL_IDS } from './relay-endpoint-config'
import { relaySlotConfigSchema } from './relay-keys-validation'

const slotSchema = lazyZodSchema(() =>
  z.object({
    ...relaySlotConfigSchema.shape,
    id: z.string().min(1),
    channel: z.enum(RELAY_PROVIDER_CHANNEL_IDS),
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

export const relayKeysStateSchema = lazyZodSchema(() =>
  z.object({
    version: z.literal(2),
    codexConfigAppliedRevision: z.number().nullable().default(null),
    channels: z.record(
      z.enum(RELAY_PROVIDER_CHANNEL_IDS),
      z.object({ activeSlotId: z.string().nullable() })
    ),
    slots: z.array(slotSchema)
  })
)

const relayKeysStateV1Schema = lazyZodSchema(() =>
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
        ...slotSchema.shape,
        channel: z.enum(['global', ...RELAY_PROVIDER_CHANNEL_IDS])
      })
    )
  })
)

export type RelayKeysStoredState = z.infer<typeof relayKeysStateSchema>
export type StoredRelayKeySlot = RelayKeysStoredState['slots'][number]
type LegacyRelayKeysState = z.infer<typeof relayKeysStateV1Schema>

function migrateLegacyRelayKeysState(legacy: LegacyRelayKeysState): RelayKeysStoredState {
  const slots = legacy.slots.flatMap((slot) =>
    slot.channel === 'global' ? [] : [{ ...slot, channel: slot.channel }]
  )
  const global = legacy.slots.find(
    (slot) => slot.id === legacy.globalActiveSlotId && slot.channel === 'global'
  )
  return {
    version: 2,
    codexConfigAppliedRevision: null,
    channels: mapRelayProviderChannels((channel) => {
      const settings = legacy.channels[channel]
      if (settings.mode === 'inherit-global' && global) {
        let id = `migrated-${channel}-${global.id}`
        while (slots.some((slot) => slot.id === id)) {
          id = `${id}-copy`
        }
        slots.push({ ...structuredClone(global), id, channel })
        return { activeSlotId: id }
      }
      const id = settings.mode === 'override' ? settings.activeSlotId : null
      return {
        activeSlotId: slots.some((slot) => slot.id === id && slot.channel === channel) ? id : null
      }
    }),
    slots
  }
}

export function migrateRelayKeysState(state: unknown): RelayKeysStoredState {
  const current = relayKeysStateSchema.safeParse(state)
  return current.success
    ? current.data
    : migrateLegacyRelayKeysState(relayKeysStateV1Schema.parse(state))
}
