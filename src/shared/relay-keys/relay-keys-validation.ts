import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'
import { normalizeRelayModelOverride } from './relay-env-builder'

export const MAX_RELAY_MODELS = 1000

export const relayCodexReasoningLevels = [
  'none',
  'minimal',
  'low',
  'medium',
  'high',
  'xhigh',
  'max'
] as const

export const relayModelNameSchema = lazyZodSchema(() =>
  z
    .string()
    .trim()
    .min(1)
    .max(256)
    .refine((model) => normalizeRelayModelOverride(model) !== undefined)
)

export const relayCodexModelSchema = lazyZodSchema(() =>
  z
    .object({
      displayName: z.string().trim().min(1).max(120),
      model: relayModelNameSchema,
      contextWindow: z.number().int().positive().max(10_000_000),
      reasoningLevels: z.array(z.enum(relayCodexReasoningLevels)).max(7),
      defaultReasoningLevel: z.enum(relayCodexReasoningLevels),
      fast: z.boolean(),
      lite: z.boolean(),
      toolMode: z.enum(['default', 'direct', 'code_mode_only'])
    })
    .refine(
      (model) =>
        model.reasoningLevels.length === 0 ||
        model.reasoningLevels.includes(model.defaultReasoningLevel)
    )
    .refine((model) => new Set(model.reasoningLevels).size === model.reasoningLevels.length)
)

export const relaySlotConfigSchema = lazyZodSchema(() =>
  z.object({
    defaultModel: relayModelNameSchema.optional(),
    contextWindow: z.number().int().positive().max(10_000_000).optional(),
    maxOutputTokens: z.number().int().positive().max(2_000_000).optional(),
    reasoningEffort: z.enum(['low', 'medium', 'high', 'xhigh']).optional(),
    note: z.string().trim().max(200).optional(),
    website: z
      .url({ protocol: /^https?$/ })
      .max(2048)
      .optional(),
    codexModels: z.array(relayCodexModelSchema).max(MAX_RELAY_MODELS).optional()
  })
)
