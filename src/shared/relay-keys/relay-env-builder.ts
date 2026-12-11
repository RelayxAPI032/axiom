import {
  RELAY_CHANNEL_ENDPOINTS,
  resolveRelayChannelForAgent,
  type RelayProviderChannelId
} from './relay-endpoint-config'

export function maskRelayApiKey(rawKey: string): string {
  const mask = '\u2022'.repeat(4)
  return rawKey.length >= 12 ? `${rawKey.slice(0, 4)}${mask}${rawKey.slice(-4)}` : mask
}

export function buildRelayEnvForAgent(
  agent: string,
  apiKey: string | null
): Record<string, string> {
  const channel = resolveRelayChannelForAgent(agent)
  const { officialBaseUrl } = RELAY_CHANNEL_ENDPOINTS[channel]
  switch (channel) {
    case 'claude':
      return {
        ANTHROPIC_BASE_URL: officialBaseUrl,
        ...(apiKey ? { ANTHROPIC_API_KEY: apiKey } : {})
      }
    case 'codex':
      return { OPENAI_BASE_URL: officialBaseUrl, ...(apiKey ? { OPENAI_API_KEY: apiKey } : {}) }
    case 'antigravity':
    case 'gemini':
      return {
        GOOGLE_GEMINI_BASE_URL: officialBaseUrl,
        ...(channel === 'gemini' ? { NO_BROWSER: 'true' } : {}),
        ...(apiKey ? { GEMINI_API_KEY: apiKey } : {})
      }
    case 'grok':
      return { XAI_BASE_URL: officialBaseUrl, ...(apiKey ? { XAI_API_KEY: apiKey } : {}) }
    case 'openai-compat':
      return {
        OPENAI_BASE_URL: officialBaseUrl,
        OPENAI_API_BASE: officialBaseUrl,
        ...(apiKey ? { OPENAI_API_KEY: apiKey } : {})
      }
  }
}

export function buildRelayTerminalShellEnv(
  resolvedKeys: Partial<Record<RelayProviderChannelId, string | null>>
): Record<string, string> {
  return {
    ...buildRelayEnvForAgent('claude', resolvedKeys.claude ?? null),
    // Each shared variable can carry one key. Dedicated launches use their own channel.
    ...buildRelayEnvForAgent('openai-compat', resolvedKeys['openai-compat'] ?? null),
    ...buildRelayEnvForAgent('codex', resolvedKeys.codex ?? null),
    ...buildRelayEnvForAgent('antigravity', resolvedKeys.antigravity ?? null),
    ...buildRelayEnvForAgent('gemini', resolvedKeys.gemini ?? null),
    ...buildRelayEnvForAgent('grok', resolvedKeys.grok ?? null)
  }
}
