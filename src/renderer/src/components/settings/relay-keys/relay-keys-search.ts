import type { Translate } from '@/i18n/use-translate'
import type { RelayProviderChannelId } from '../../../../../shared/relay-keys'
import type { SettingsSearchEntry } from '../search/settings-search'

export function getRelayChannelLabels(t: Translate): Record<RelayProviderChannelId, string> {
  return {
    claude: t('relayKeys.providers.claude', 'Claude'),
    codex: t('relayKeys.providers.codex', 'Codex'),
    antigravity: t('relayKeys.providers.antigravity', 'Antigravity'),
    gemini: t('relayKeys.providers.gemini', 'Gemini'),
    grok: t('relayKeys.providers.grok', 'Grok'),
    'openai-compat': t('relayKeys.providers.openaiCompatible', 'OpenAI-compatible')
  }
}

export function getRelayKeysPaneSearchEntries(t: Translate): SettingsSearchEntry[] {
  return [
    {
      title: t('relayKeys.nav.title', 'Relay API Keys'),
      description: t(
        'relayKeys.nav.description',
        'Manage API keys for https://ai.kvax.top across all agents.'
      ),
      keywords: ['API Key', 'Relay', 'ai.kvax.top', 'CC-Switch']
    },
    {
      title: t('relayKeys.channels.title', 'Channel API keys'),
      keywords: Object.values(getRelayChannelLabels(t))
    }
  ]
}
