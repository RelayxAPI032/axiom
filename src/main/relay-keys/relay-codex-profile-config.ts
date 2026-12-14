import { readFile, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { parse as parseToml } from 'smol-toml'
import { getSystemCodexHomePath } from '../codex/configuration/homes/codex-home-paths'
import { readRelayCodexConfigFile, writeRelayCodexConfigFile } from './relay-codex-config-file'
import type { StoredRelayKeySlot } from './relay-keys-store'
import { CODEX_RELAY_PROVIDER_ID } from './relay-managed-cli-configs'
import { catalogCodexProfileModels, type CodexModelCatalog } from './codex-profile-model-catalog'
import { inCredentialFileOrder, stageCredentialFile } from '../credentials/credential-file-io'
import {
  RELAY_BRAND_NAME,
  RELAY_CHANNEL_ENDPOINTS
} from '../../shared/relay-keys/relay-endpoint-config'
import { updateCodexTomlSettings } from './relay-codex-toml-edit'

const MODEL_CATALOG_NAME = 'axiom-relay-model-catalog.json'
const CODEX_PROVIDER_TABLE = ['model_providers', CODEX_RELAY_PROVIDER_ID]

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function profileSettings(slot: StoredRelayKeySlot | null): Record<string, string | number> {
  if (!slot) {
    return {}
  }
  const first = slot.codexModels?.[0]
  const model = slot.defaultModel ?? first?.model
  const effort =
    slot.reasoningEffort ??
    (first?.reasoningLevels.length ? first.defaultReasoningLevel : undefined)
  return {
    ...(model ? { model } : {}),
    ...(effort ? { model_reasoning_effort: effort } : {}),
    ...(slot.contextWindow ? { model_context_window: slot.contextWindow } : {}),
    ...(slot.maxOutputTokens ? { model_max_output_tokens: slot.maxOutputTokens } : {}),
    ...(first ? { model_catalog_json: MODEL_CATALOG_NAME } : {})
  }
}

export function renderCodexRelayProfileConfig(
  content: string,
  slot: StoredRelayKeySlot | null,
  previous: StoredRelayKeySlot | null = null,
  routingOnly = false
): string {
  let parsed: Record<string, unknown>
  try {
    parsed = parseToml(content.replace(/^\uFEFF/, ''))
  } catch {
    throw new Error(
      'Codex config.toml could not be decoded; correct its TOML syntax before continuing'
    )
  }
  const next = profileSettings(slot)
  const old = profileSettings(previous)
  const settings: { path: string[]; value: string | null }[] = []
  const sameProfile = slot !== null && slot.id === previous?.id
  for (const key of routingOnly ? [] : new Set([...Object.keys(old), ...Object.keys(next)])) {
    const value = next[key]
    if (sameProfile && old[key] === value) {
      continue
    }
    if (value !== undefined) {
      settings.push({ path: [key], value: JSON.stringify(value) })
    } else if (parsed[key] === old[key]) {
      settings.push({ path: [key], value: null })
    }
  }
  if (
    !routingOnly &&
    !next.model_catalog_json &&
    parsed.model_catalog_json === MODEL_CATALOG_NAME
  ) {
    settings.push({ path: ['model_catalog_json'], value: null })
  }
  if (slot) {
    const configured = isRecord(parsed.model_providers)
      ? parsed.model_providers[CODEX_RELAY_PROVIDER_ID]
      : undefined
    const provider = isRecord(configured) ? configured : undefined
    const providerUpdates: [string, string | null][] = [
      ['name', JSON.stringify(RELAY_BRAND_NAME)],
      ['base_url', JSON.stringify(RELAY_CHANNEL_ENDPOINTS.codex.officialBaseUrl)],
      ['wire_api', JSON.stringify('responses')],
      ['requires_openai_auth', 'false'],
      ['env_key', JSON.stringify('OPENAI_API_KEY')],
      ['experimental_bearer_token', null]
    ]
    settings.push(
      ...(parsed.model_provider === CODEX_RELAY_PROVIDER_ID
        ? []
        : [{ path: ['model_provider'], value: JSON.stringify(CODEX_RELAY_PROVIDER_ID) }]),
      ...providerUpdates
        .filter(([key, value]) => {
          if (
            routingOnly &&
            (key === 'name' || key === 'wire_api') &&
            provider?.[key] !== undefined
          ) {
            return false
          }
          return value === null
            ? provider?.[key] !== undefined
            : provider?.[key] !== JSON.parse(value)
        })
        .map(([key, value]) => ({ path: [...CODEX_PROVIDER_TABLE, key], value }))
    )
    if (provider?.model_catalog_json === MODEL_CATALOG_NAME) {
      settings.push({ path: [...CODEX_PROVIDER_TABLE, 'model_catalog_json'], value: null })
    }
  } else if (parsed.model_provider === CODEX_RELAY_PROVIDER_ID) {
    settings.push({ path: ['model_provider'], value: null })
  }
  try {
    return updateCodexTomlSettings(content, settings)
  } catch {
    throw new Error('Codex config.toml could not be updated while preserving its existing settings')
  }
}

export async function writeCodexRelayProfileConfig(
  slot: StoredRelayKeySlot | null,
  codexHome = getSystemCodexHomePath(),
  catalog?: CodexModelCatalog | (() => Promise<CodexModelCatalog>),
  shouldPublish: () => boolean | Promise<boolean> = () => true,
  previous: StoredRelayKeySlot | null = null,
  routingOnly = false
): Promise<boolean> {
  const configPath = join(codexHome, 'config.toml')
  const catalogPath = join(codexHome, MODEL_CATALOG_NAME)
  const models = slot?.codexModels
  return inCredentialFileOrder(configPath, async () => {
    if (!(await shouldPublish())) {
      return false
    }
    const initialSnapshot = await readRelayCodexConfigFile(configPath)
    const original = initialSnapshot.content
    if (!slot && original === null) {
      return true
    }
    const render = (content: string | null) =>
      renderCodexRelayProfileConfig(
        content ?? '',
        slot,
        content === null ? null : previous,
        routingOnly && content !== null
      )
    const next = render(original)
    let previousCatalog: string | null = null
    let writtenCatalog: string | null = null
    if (models?.length) {
      let current: string | null = null
      try {
        current = await readFile(catalogPath, 'utf8')
      } catch (error) {
        if (!isRecord(error) || error.code !== 'ENOENT') {
          throw error
        }
      }
      if (!routingOnly || original === null || current === null) {
        const source = typeof catalog === 'function' ? await catalog() : catalog
        const contents = `${JSON.stringify(catalogCodexProfileModels(models, source), null, 2)}\n`
        if (current !== contents) {
          previousCatalog = current
          if (
            await stageCredentialFile(catalogPath, contents, {
              createDirectory: true,
              durable: true,
              shouldPublish
            })
          ) {
            writtenCatalog = contents
          }
        }
      }
    }
    const restoreCatalog = async () => {
      if (
        writtenCatalog === null ||
        (await readFile(catalogPath, 'utf8').catch(() => null)) !== writtenCatalog
      ) {
        return
      }
      await (previousCatalog === null
        ? unlink(catalogPath)
        : stageCredentialFile(catalogPath, previousCatalog, { durable: true }))
    }
    try {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        if (!(await shouldPublish())) {
          await restoreCatalog()
          return false
        }
        const snapshot =
          attempt === 0 ? initialSnapshot : await readRelayCodexConfigFile(configPath)
        const current = snapshot.content
        const updated = attempt === 0 ? next : render(current)
        if (
          updated === current ||
          (await writeRelayCodexConfigFile(snapshot, updated, shouldPublish))
        ) {
          return true
        }
      }
      throw new Error('Codex configuration changed while the relay profile was being saved')
    } catch (error) {
      await restoreCatalog()
      throw error
    }
  })
}
