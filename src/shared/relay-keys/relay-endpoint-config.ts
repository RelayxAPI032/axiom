import { ALL_TUI_AGENTS } from '../agent-launch/catalog/tui-agent-display-names'

export const LOCKED_RELAY_ORIGIN = 'https://ai.kvax.top' as const
export const LOCKED_RELAY_HOST = 'ai.kvax.top' as const
export const RELAY_BRAND_NAME = 'RelayX API' as const
export const APP_BRAND_NAME = 'Axiom' as const

export const RELAY_PROVIDER_CHANNEL_IDS = [
  'claude',
  'codex',
  'antigravity',
  'gemini',
  'grok',
  'openai-compat'
] as const
export const RELAY_CHANNEL_IDS = ['global', ...RELAY_PROVIDER_CHANNEL_IDS] as const

export type RelayProviderChannelId = (typeof RELAY_PROVIDER_CHANNEL_IDS)[number]
export type RelayChannelId = (typeof RELAY_CHANNEL_IDS)[number]

export type RelayChannelEndpointSpec = {
  id: RelayProviderChannelId
  label: string
  description: string
  officialBaseUrl: string
  officialPathSuffix: string
  probeUrl: string
  probeAuthStyle: 'anthropic' | 'bearer' | 'google'
  agentIds: readonly string[]
}

const V1_BASE_URL = `${LOCKED_RELAY_ORIGIN}/v1`
const V1_MODELS_URL = `${V1_BASE_URL}/models`
const GEMINI_MODELS_PATH = '/v1beta/models'
const GEMINI_MODELS_URL = `${LOCKED_RELAY_ORIGIN}${GEMINI_MODELS_PATH}`

const DEDICATED_CHANNELS = {
  claude: {
    id: 'claude',
    label: 'Claude',
    description: 'Anthropic Messages API for Claude, Claude Agent Teams, and OpenClaude.',
    officialBaseUrl: LOCKED_RELAY_ORIGIN,
    officialPathSuffix: '/v1/messages',
    probeUrl: V1_MODELS_URL,
    probeAuthStyle: 'anthropic',
    agentIds: ['claude', 'claude-agent-teams', 'openclaude']
  },
  codex: {
    id: 'codex',
    label: 'Codex',
    description: 'OpenAI Responses API for Codex.',
    officialBaseUrl: V1_BASE_URL,
    officialPathSuffix: '/v1/responses',
    probeUrl: V1_MODELS_URL,
    probeAuthStyle: 'bearer',
    agentIds: ['codex']
  },
  antigravity: {
    id: 'antigravity',
    label: 'Antigravity',
    description: 'Gemini API for the Antigravity CLI.',
    officialBaseUrl: LOCKED_RELAY_ORIGIN,
    officialPathSuffix: GEMINI_MODELS_PATH,
    probeUrl: GEMINI_MODELS_URL,
    probeAuthStyle: 'google',
    agentIds: ['antigravity']
  },
  gemini: {
    id: 'gemini',
    label: 'Gemini',
    description: 'Gemini API for Gemini CLI.',
    officialBaseUrl: LOCKED_RELAY_ORIGIN,
    officialPathSuffix: GEMINI_MODELS_PATH,
    probeUrl: GEMINI_MODELS_URL,
    probeAuthStyle: 'google',
    agentIds: ['gemini']
  },
  grok: {
    id: 'grok',
    label: 'Grok',
    description: 'xAI Chat Completions API for Grok.',
    officialBaseUrl: V1_BASE_URL,
    officialPathSuffix: '/v1/chat/completions',
    probeUrl: V1_MODELS_URL,
    probeAuthStyle: 'bearer',
    agentIds: ['grok']
  }
} satisfies Record<Exclude<RelayProviderChannelId, 'openai-compat'>, RelayChannelEndpointSpec>

const dedicatedAgentIds = new Set(
  Object.values(DEDICATED_CHANNELS).flatMap(({ agentIds }) => agentIds)
)

export const RELAY_CHANNEL_ENDPOINTS: Record<RelayProviderChannelId, RelayChannelEndpointSpec> = {
  ...DEDICATED_CHANNELS,
  'openai-compat': {
    id: 'openai-compat',
    label: 'OpenAI-compatible',
    description: 'OpenAI-compatible Chat Completions API for other CLI agents.',
    officialBaseUrl: V1_BASE_URL,
    officialPathSuffix: '/v1/chat/completions',
    probeUrl: V1_MODELS_URL,
    probeAuthStyle: 'bearer',
    agentIds: ALL_TUI_AGENTS.filter((agent) => !dedicatedAgentIds.has(agent))
  }
}

for (const endpoint of Object.values(RELAY_CHANNEL_ENDPOINTS)) {
  Object.freeze(endpoint.agentIds)
  Object.freeze(endpoint)
}
Object.freeze(RELAY_CHANNEL_ENDPOINTS)

export function mapRelayProviderChannels<T>(
  map: (channel: RelayProviderChannelId) => T
): Record<RelayProviderChannelId, T> {
  return {
    claude: map('claude'),
    codex: map('codex'),
    antigravity: map('antigravity'),
    gemini: map('gemini'),
    grok: map('grok'),
    'openai-compat': map('openai-compat')
  }
}

export function resolveRelayChannelForAgent(agent: string): RelayProviderChannelId {
  const id = agent.trim().toLowerCase()
  if (id === 'agy') {
    return 'antigravity'
  }
  return (
    Object.values(RELAY_CHANNEL_ENDPOINTS).find((endpoint) => endpoint.agentIds.includes(id))?.id ??
    'openai-compat'
  )
}
