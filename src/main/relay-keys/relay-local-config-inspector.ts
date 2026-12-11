import { constants } from 'node:fs'
import { open } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { parseEnv } from 'node:util'
import { parse as parseToml } from 'smol-toml'
import {
  LOCKED_RELAY_ORIGIN,
  maskRelayApiKey,
  normalizeRelayModelOverride,
  resolveRelayChannelForAgent,
  type LocalAgentConfigSnapshot,
  type LocalApiInspectionReport,
  type RelayReasoningEffort
} from '../../shared/relay-keys'

type AgentId = LocalAgentConfigSnapshot['agentId']
type ConfigRecord = Record<string, unknown>
type LocalConfig = {
  apiKey?: string
  baseUrl?: string
  defaultModel?: string
  contextWindow?: number
  reasoningEffort?: string
}
type ConfigSource = { source: string; config: LocalConfig }

const AGENT_IDS = ['claude', 'codex', 'antigravity', 'gemini', 'grok', 'opencode'] as const
const MAX_CONFIG_BYTES = 256 * 1024

function record(value: unknown): ConfigRecord {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as ConfigRecord) : {}
}

async function readConfig(path: string, parse: (text: string) => unknown): Promise<ConfigRecord> {
  try {
    const file = await open(join(homedir(), path), constants.O_RDONLY | constants.O_NONBLOCK)
    try {
      const stat = await file.stat()
      if (!stat.isFile() || stat.size > MAX_CONFIG_BYTES) {
        return {}
      }
      const buffer = Buffer.alloc(MAX_CONFIG_BYTES + 1)
      let length = 0
      while (length < buffer.length) {
        const { bytesRead } = await file.read(buffer, length, buffer.length - length)
        if (bytesRead === 0) {
          break
        }
        length += bytesRead
      }
      return length > MAX_CONFIG_BYTES ? {} : record(parse(buffer.toString('utf8', 0, length)))
    } finally {
      await file.close()
    }
  } catch {
    return {}
  }
}

function text(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) {
      return value.trim()
    }
  }
  return undefined
}

function localKey(...values: unknown[]): string | undefined {
  for (const value of values) {
    const key = text(value)
    if (!key) {
      continue
    }
    const variable = /^\{env:([a-z_][a-z0-9_]*)\}$/i.exec(key)?.[1]
    const resolved = variable ? text(process.env[variable]) : key
    if (resolved && /^[!-~]+$/.test(resolved) && !/^(\$|\{)/.test(resolved)) {
      return resolved
    }
  }
  return undefined
}

function envConfig(
  env: ConfigRecord,
  keyNames: readonly string[],
  baseUrlName: string,
  modelName: string
): LocalConfig {
  return {
    apiKey: localKey(...keyNames.map((name) => env[name])),
    baseUrl: text(env[baseUrlName]),
    defaultModel: text(env[modelName])
  }
}

const claudeEnv = (env: ConfigRecord) =>
  envConfig(
    env,
    ['ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_API_KEY'],
    'ANTHROPIC_BASE_URL',
    'ANTHROPIC_MODEL'
  )
const geminiEnv = (env: ConfigRecord) =>
  envConfig(env, ['GEMINI_API_KEY', 'GOOGLE_API_KEY'], 'GOOGLE_GEMINI_BASE_URL', 'GEMINI_MODEL')
const grokEnv = (env: ConfigRecord) => envConfig(env, ['XAI_API_KEY'], 'XAI_BASE_URL', 'GROK_MODEL')
const openAiEnv = (env: ConfigRecord) =>
  envConfig(env, ['OPENAI_API_KEY'], 'OPENAI_BASE_URL', 'OPENAI_MODEL')

function settingsConfig(settings: ConfigRecord, env: LocalConfig): LocalConfig {
  return {
    apiKey: env.apiKey ?? localKey(settings.apiKey, settings.api_key),
    baseUrl: env.baseUrl ?? text(settings.baseUrl, settings.baseURL, settings.base_url),
    defaultModel: text(settings.model, record(settings.model).name) ?? env.defaultModel
  }
}

async function jsonSource(
  path: string,
  detect: (settings: ConfigRecord) => LocalConfig
): Promise<ConfigSource> {
  return { source: `~/${path}`, config: detect(await readConfig(path, JSON.parse)) }
}

function processSource(config: LocalConfig): ConfigSource {
  return { source: 'process.env', config }
}

async function codexSources(): Promise<ConfigSource[]> {
  const path = '.codex/config.toml'
  const [settings, auth] = await Promise.all([
    readConfig(path, parseToml),
    jsonSource('.codex/auth.json', (data) => ({ apiKey: localKey(data.OPENAI_API_KEY) }))
  ])
  const providerId = text(settings.model_provider)
  const provider = providerId ? record(record(settings.model_providers)[providerId]) : {}
  const envKey = text(provider.env_key)
  const providerKey = envKey && /^[a-z_][a-z0-9_]*$/i.test(envKey) ? process.env[envKey] : undefined
  const env = openAiEnv(process.env)
  const contextWindow = settings.model_context_window
  return [
    {
      source: `~/${path}`,
      config: {
        baseUrl: text(provider.base_url),
        defaultModel: text(settings.model),
        contextWindow:
          typeof contextWindow === 'number' &&
          Number.isSafeInteger(contextWindow) &&
          contextWindow > 0
            ? contextWindow
            : undefined,
        reasoningEffort: text(settings.model_reasoning_effort)
      }
    },
    processSource({ ...env, apiKey: localKey(providerKey, env.apiKey) }),
    auth
  ]
}

function openCodeSettings(settings: ConfigRecord): LocalConfig {
  const providers = record(settings.provider)
  const providerIds = Object.keys(providers)
  const model = text(settings.model)
  const modelProvider = model?.includes('/') ? model.split('/')[0] : undefined
  const providerId = modelProvider ?? (providerIds.length === 1 ? providerIds[0] : null) ?? 'openai'
  const options = record(record(providers[providerId]).options)
  const env = openAiEnv(record(settings.env))
  return settingsConfig(settings, {
    ...env,
    apiKey: localKey(options.apiKey, env.apiKey),
    baseUrl: text(options.baseURL, env.baseUrl)
  })
}

async function providerSources(
  paths: string[],
  fromEnv: (env: ConfigRecord) => LocalConfig
): Promise<ConfigSource[]> {
  const sources = await Promise.all(
    paths.map((path) =>
      jsonSource(path, (settings) => settingsConfig(settings, fromEnv(record(settings.env))))
    )
  )
  return [...sources, processSource(fromEnv(process.env))]
}

async function readSources(agentId: AgentId): Promise<ConfigSource[]> {
  switch (agentId) {
    case 'claude':
      return providerSources(['.claude/settings.json'], claudeEnv)
    case 'codex':
      return codexSources()
    case 'antigravity':
      return providerSources(
        ['.gemini/antigravity/settings.json', '.gemini/settings.json'],
        geminiEnv
      )
    case 'gemini':
      return [
        { source: '~/.gemini/.env', config: geminiEnv(await readConfig('.gemini/.env', parseEnv)) },
        ...(await providerSources(['.gemini/settings.json'], geminiEnv))
      ]
    case 'grok':
      return providerSources(['.grok/settings.json', '.grok/config.json'], grokEnv)
    case 'opencode':
      return [
        ...(await Promise.all(
          ['.config/opencode/opencode.json', '.opencode/config.json'].map((path) =>
            jsonSource(path, openCodeSettings)
          )
        )),
        processSource(openAiEnv(process.env))
      ]
  }
}

function publicBaseUrl(value: string | undefined): string | undefined {
  try {
    const url = new URL(value ?? '')
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      return undefined
    }
    if (!url.username && !url.password && !url.search && !url.hash) {
      return value
    }
    return `${url.origin}${url.pathname}`
  } catch {
    return undefined
  }
}

async function detect(agentId: AgentId): Promise<LocalConfig & { sources: string[] }> {
  const found = (await readSources(agentId)).filter(({ config }) =>
    Object.values(config).some(Boolean)
  )
  const keys = found.flatMap(({ config }) => (config.apiKey ? [config.apiKey] : []))
  const visible = (value: string | undefined) =>
    value && !keys.some((key) => value.includes(key)) ? value : undefined
  const first = <K extends keyof LocalConfig>(field: K): LocalConfig[K] =>
    found.find(({ config }) => config[field] !== undefined)?.config[field]
  return {
    apiKey: keys[0],
    baseUrl: visible(publicBaseUrl(first('baseUrl'))),
    defaultModel: normalizeRelayModelOverride(visible(first('defaultModel'))),
    contextWindow: first('contextWindow'),
    reasoningEffort: visible(first('reasoningEffort')),
    sources: found.map(({ source }) => source)
  }
}

async function inspectAgent(agentId: AgentId): Promise<LocalAgentConfigSnapshot> {
  const { apiKey, baseUrl, defaultModel, contextWindow, reasoningEffort, sources } =
    await detect(agentId)
  return {
    agentId,
    channel: resolveRelayChannelForAgent(agentId),
    configured: Boolean(apiKey || baseUrl),
    maskedKey: apiKey ? maskRelayApiKey(apiKey) : null,
    canImportKey: Boolean(apiKey),
    detectedBaseUrl: baseUrl ?? null,
    pointsToLockedRelay: Boolean(
      baseUrl?.startsWith(LOCKED_RELAY_ORIGIN) && new URL(baseUrl).origin === LOCKED_RELAY_ORIGIN
    ),
    detectedModel: defaultModel ?? null,
    detectedContextWindow: contextWindow ?? null,
    detectedReasoningEffort: reasoningEffort ?? null,
    sources
  }
}

export async function inspectLocalAgentApiConfigs(): Promise<LocalApiInspectionReport> {
  const agents = await Promise.all(AGENT_IDS.map(inspectAgent))
  return { checkedAt: Date.now(), agents }
}

export async function readRawLocalKeyForImport(agentId: AgentId): Promise<{
  apiKey: string
  defaultModel?: string
  contextWindow?: number
  reasoningEffort?: RelayReasoningEffort
} | null> {
  const { apiKey, defaultModel, contextWindow, reasoningEffort } = await detect(agentId)
  if (!apiKey) {
    return null
  }
  const validEffort =
    reasoningEffort === 'low' ||
    reasoningEffort === 'medium' ||
    reasoningEffort === 'high' ||
    reasoningEffort === 'xhigh'
  return {
    apiKey,
    defaultModel,
    contextWindow: contextWindow && contextWindow <= 10_000_000 ? contextWindow : undefined,
    reasoningEffort: validEffort ? reasoningEffort : undefined
  }
}
