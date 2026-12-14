import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import {
  RELAY_BRAND_NAME,
  RELAY_CHANNEL_ENDPOINTS,
  buildRelayEnvForAgent,
  normalizeRelayModelOverride,
  type RelaySlotConfigOverrides
} from '../../shared/relay-keys'
import { inCredentialFileOrder, stageCredentialFile } from '../credentials/credential-file-io'

export const CODEX_RELAY_PROVIDER_ID = 'relayx_api'

function managedDir(name: string): string {
  return join(homedir(), '.axiom-agent', 'relay-managed', name)
}

async function readManagedFile(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null
    }
    throw error
  }
}

export async function ensureManagedCodexRelayConfig(
  apiKey: string | null,
  overrides?: RelaySlotConfigOverrides
): Promise<{ codexHome: string; env: Record<string, string> }> {
  const codexHome = managedDir('codex-home')
  const path = join(codexHome, 'config.toml')
  const { reasoningEffort, contextWindow } = overrides ?? {}
  const defaultModel = normalizeRelayModelOverride(overrides?.defaultModel)
  const settings = [`model_provider = "${CODEX_RELAY_PROVIDER_ID}"`]
  if (defaultModel) {
    settings.push(`model = ${JSON.stringify(defaultModel)}`)
  }
  if (reasoningEffort) {
    settings.push(`model_reasoning_effort = ${JSON.stringify(reasoningEffort)}`)
  }
  if (contextWindow) {
    settings.push(`model_context_window = ${Math.trunc(contextWindow)}`)
  }
  const config = `${settings.join('\n')}

[model_providers.${CODEX_RELAY_PROVIDER_ID}]
name = "${RELAY_BRAND_NAME}"
base_url = "${RELAY_CHANNEL_ENDPOINTS.codex.officialBaseUrl}"
wire_api = "responses"
requires_openai_auth = false
env_key = "OPENAI_API_KEY"
`
  await inCredentialFileOrder(path, async () => {
    if ((await readManagedFile(path)) !== config) {
      await stageCredentialFile(path, config, { createDirectory: true, durable: true })
    }
  })
  return { codexHome, env: { CODEX_HOME: codexHome, ...buildRelayEnvForAgent('codex', apiKey) } }
}

export async function ensureManagedAntigravityRelayConfig(
  apiKey: string | null,
  overrides?: RelaySlotConfigOverrides
): Promise<{ geminiDir: string; env: Record<string, string> }> {
  const geminiDir = managedDir('antigravity-dir')
  const path = join(geminiDir, 'settings.json')
  await inCredentialFileOrder(path, async () => {
    const raw = await readManagedFile(path)
    let settings: object = {}
    if (raw !== null) {
      try {
        const parsed: unknown = JSON.parse(raw)
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('Expected settings object')
        }
        if ('modelProvider' in parsed && parsed.modelProvider === 'gemini') {
          return
        }
        settings = parsed
      } catch {
        throw new Error('Managed Antigravity settings could not be decoded')
      }
    }
    await stageCredentialFile(
      path,
      `${JSON.stringify({ ...settings, modelProvider: 'gemini' }, null, 2)}\n`,
      { createDirectory: true, durable: true }
    )
  })
  return { geminiDir, env: buildRelayEnvForAgent('antigravity', apiKey, overrides) }
}
