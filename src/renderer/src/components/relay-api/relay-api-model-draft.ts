import type { RelayCodexModel, RelayCodexReasoningLevel } from '../../../../shared/relay-keys'
import { normalizeRelayModelOverride } from '../../../../shared/relay-keys/relay-env-builder'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'

export type RelayApiModelDraft = Omit<RelayCodexModel, 'contextWindow'> & {
  id: string
  contextWindow: string
}

export const RELAY_EDITOR_REASONING_LEVELS: RelayCodexReasoningLevel[] = [
  'none',
  'minimal',
  'low',
  'medium',
  'high',
  'xhigh',
  'max'
]

export function summarizeRelayReasoningLevels(
  levels: RelayCodexReasoningLevel[],
  labels: Record<RelayCodexReasoningLevel, string>
): string {
  const groups: RelayCodexReasoningLevel[][] = []
  for (const level of RELAY_EDITOR_REASONING_LEVELS.filter((item) => levels.includes(item))) {
    const previous = groups.at(-1)
    if (
      previous &&
      RELAY_EDITOR_REASONING_LEVELS.indexOf(level) ===
        RELAY_EDITOR_REASONING_LEVELS.indexOf(previous.at(-1) ?? level) + 1
    ) {
      previous.push(level)
    } else {
      groups.push([level])
    }
  }
  return groups
    .map((group) =>
      group.length > 2
        ? `${labels[group[0]]} → ${labels[group.at(-1) ?? group[0]]}`
        : group.map((level) => labels[level]).join(', ')
    )
    .join(', ')
}

export function createRelayApiModelDraft(model?: Partial<RelayCodexModel>): RelayApiModelDraft {
  return {
    id: createNonSecureContextUuid(),
    displayName: model?.displayName ?? model?.model ?? '',
    model: model?.model ?? '',
    contextWindow: String(model?.contextWindow ?? 272000),
    reasoningLevels: model?.reasoningLevels
      ? [...model.reasoningLevels]
      : ['low', 'medium', 'high', 'xhigh', 'max'],
    defaultReasoningLevel: model?.defaultReasoningLevel ?? 'high',
    fast: model?.fast ?? true,
    lite: model?.lite ?? false,
    toolMode: model?.toolMode ?? 'default'
  }
}

export function parseRelayTokens(value: string): number | null {
  const trimmed = value.trim()
  const tokens = Number(trimmed)
  return /^\d+$/.test(trimmed) && Number.isSafeInteger(tokens) && tokens > 0 ? tokens : null
}

export function relayApiModelIsValid(model: RelayApiModelDraft): boolean {
  const context = parseRelayTokens(model.contextWindow)
  return Boolean(
    model.displayName.trim() &&
    model.displayName.trim().length <= 120 &&
    isRelayModelNameValid(model.model) &&
    context &&
    context <= 10000000 &&
    (model.reasoningLevels.length === 0 ||
      model.reasoningLevels.includes(model.defaultReasoningLevel))
  )
}

export function isRelayModelNameValid(value: string): boolean {
  return value.trim().length <= 256 && normalizeRelayModelOverride(value) !== undefined
}

export function serializeRelayApiModel(model: RelayApiModelDraft): RelayCodexModel {
  return {
    displayName: model.displayName.trim(),
    model: model.model.trim(),
    contextWindow: parseRelayTokens(model.contextWindow) ?? 272000,
    reasoningLevels: model.reasoningLevels,
    defaultReasoningLevel: model.defaultReasoningLevel,
    fast: model.fast,
    lite: model.lite,
    toolMode: model.toolMode
  }
}
