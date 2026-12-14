import { runProcess } from '@orca/process-host'
import { CODEX_NATIVE_MODEL_TEMPLATE } from './codex-native-model-template'

type CodexModelRecord = Record<string, unknown> & { slug: string }
export type CodexModelCatalog = { models: CodexModelRecord[] }
export const FALLBACK_CODEX_MODEL_CATALOG: CodexModelCatalog = {
  models: [CODEX_NATIVE_MODEL_TEMPLATE]
}

const catalogByCommand = new Map<string, Promise<CodexModelCatalog>>()

function isCodexModelRecord(model: unknown): model is CodexModelRecord {
  return (
    model !== null &&
    typeof model === 'object' &&
    'slug' in model &&
    typeof model.slug === 'string' &&
    model.slug.length > 0
  )
}

function parseBundledModelCatalog(value: string): CodexModelCatalog {
  const text = value.replace(/^\uFEFF/, '').trim()
  const parsed: unknown = JSON.parse(text)
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !('models' in parsed) ||
    !Array.isArray(parsed.models) ||
    !parsed.models.every(isCodexModelRecord)
  ) {
    throw new Error('Codex did not return its bundled model catalog')
  }
  return { models: parsed.models }
}

export function loadBundledCodexModelCatalog(
  command: string,
  prefixArgs: readonly string[],
  env: NodeJS.ProcessEnv,
  cwd: string
): Promise<CodexModelCatalog> {
  const key = JSON.stringify([command, prefixArgs])
  let pending = catalogByCommand.get(key)
  if (!pending) {
    pending = runProcess({
      program: command,
      args: [...prefixArgs, 'debug', 'models', '--bundled'],
      env,
      cwd,
      timeoutMs: 20_000,
      maxOutputBytes: 8 * 1024 * 1024
    })
      .then((result) => {
        if (result.code !== 0) {
          throw new Error('Could not load Codex’s bundled model catalog')
        }
        const catalog = parseBundledModelCatalog(result.stdout)
        if (catalog.models.length === 0) {
          throw new Error('Codex returned an empty model catalog')
        }
        return catalog
      })
      .catch(() => {
        catalogByCommand.delete(key)
        return FALLBACK_CODEX_MODEL_CATALOG
      })
    catalogByCommand.set(key, pending)
    if (catalogByCommand.size > 12) {
      const oldest = catalogByCommand.keys().next().value
      if (oldest !== undefined && oldest !== key) {
        catalogByCommand.delete(oldest)
      }
    }
  }
  return pending
}

export function catalogCodexProfileModels(
  models: readonly {
    displayName: string
    model: string
    contextWindow: number
    reasoningLevels: readonly string[]
    defaultReasoningLevel: string
    fast: boolean
    lite: boolean
    toolMode: 'default' | 'direct' | 'code_mode_only'
  }[],
  catalog: CodexModelCatalog = FALLBACK_CODEX_MODEL_CATALOG
): CodexModelCatalog {
  return {
    models: models.map((model, index) => {
      const source = findBundledModel(model.model, catalog.models) ?? CODEX_NATIVE_MODEL_TEMPLATE
      const sourceReasoning = Array.isArray(source.supported_reasoning_levels)
        ? source.supported_reasoning_levels
        : []
      const supportedReasoning =
        model.reasoningLevels.length === 0
          ? sourceReasoning
          : model.reasoningLevels.map(
              (effort) =>
                sourceReasoning.find(
                  (level) =>
                    level !== null &&
                    typeof level === 'object' &&
                    'effort' in level &&
                    level.effort === effort
                ) ?? { effort, description: effort }
            )
      const tiers =
        model.fast &&
        Array.isArray(source.additional_speed_tiers) &&
        source.additional_speed_tiers.length > 0
          ? source.additional_speed_tiers
          : model.fast
            ? ['fast']
            : []
      const declaredServiceTiers = Array.isArray(source.service_tiers) ? source.service_tiers : []
      const serviceTiers =
        model.fast && declaredServiceTiers.length > 0
          ? declaredServiceTiers
          : model.fast
            ? [{ id: 'priority', name: 'Fast', description: 'Fast' }]
            : []
      const toolMode =
        model.toolMode === 'default'
          ? source
          : { ...source, tool_mode: model.toolMode, cc_switch_tool_mode: model.toolMode }
      return {
        ...toolMode,
        slug: model.model,
        display_name: model.displayName,
        description: model.displayName,
        visibility: 'list',
        priority: 1000 + index,
        supported_in_api: true,
        context_window: model.contextWindow,
        max_context_window: model.contextWindow,
        auto_compact_token_limit: Math.floor((model.contextWindow * 9) / 10),
        base_instructions:
          source.base_instructions ?? CODEX_NATIVE_MODEL_TEMPLATE.base_instructions,
        supports_reasoning_summaries: source.supports_reasoning_summaries ?? false,
        supports_parallel_tool_calls: source.supports_parallel_tool_calls ?? false,
        default_reasoning_level:
          model.reasoningLevels.length === 0
            ? source.default_reasoning_level
            : model.defaultReasoningLevel,
        supported_reasoning_levels: supportedReasoning,
        additional_speed_tiers: tiers,
        service_tiers: serviceTiers,
        availability_nux: null,
        upgrade: null,
        use_responses_lite: model.lite,
        cc_switch_fast: model.fast,
        cc_switch_lite: model.lite
      }
    })
  }
}

function findBundledModel(
  model: string,
  candidates: readonly CodexModelRecord[]
): CodexModelRecord | undefined {
  const longestPrefix = (value: string): CodexModelRecord | undefined =>
    candidates.reduce<CodexModelRecord | undefined>(
      (best, candidate) =>
        value.startsWith(candidate.slug) && candidate.slug.length > (best?.slug.length ?? 0)
          ? candidate
          : best,
      undefined
    )
  const exact = longestPrefix(model)
  if (exact) {
    return exact
  }
  const [namespace, name, ...rest] = model.split('/')
  return namespace !== undefined &&
    name !== undefined &&
    rest.length === 0 &&
    /^[\w-]+$/.test(namespace)
    ? longestPrefix(name)
    : undefined
}
