import type { TerminalAgent } from '../../../../shared/agent-status/identity/terminal-agent'
import type { LocalAgentConfigSnapshot, RelayChannelId } from '../../../../shared/relay-keys'

type RelayApiTab = {
  id: 'global' | TerminalAgent
  channel: RelayChannelId
  agentId: TerminalAgent | null
  localInspectAgentId: LocalAgentConfigSnapshot['agentId'] | null
  labelKey: string
  fallbackLabel: string
}

export const RELAY_API_TABS = [
  {
    id: 'global',
    channel: 'global',
    agentId: null,
    localInspectAgentId: null,
    labelKey: 'relayApi.tabs.global',
    fallbackLabel: 'Global'
  },
  {
    id: 'claude',
    channel: 'claude',
    agentId: 'claude',
    localInspectAgentId: 'claude',
    labelKey: 'relayApi.tabs.claude',
    fallbackLabel: 'Claude Code'
  },
  {
    id: 'codex',
    channel: 'codex',
    agentId: 'codex',
    localInspectAgentId: 'codex',
    labelKey: 'relayApi.tabs.codex',
    fallbackLabel: 'Codex'
  },
  {
    id: 'antigravity',
    channel: 'antigravity',
    agentId: 'antigravity',
    localInspectAgentId: 'antigravity',
    labelKey: 'relayApi.tabs.antigravity',
    fallbackLabel: 'Antigravity'
  },
  {
    id: 'gemini',
    channel: 'gemini',
    agentId: 'gemini',
    localInspectAgentId: 'gemini',
    labelKey: 'relayApi.tabs.gemini',
    fallbackLabel: 'Gemini CLI'
  },
  {
    id: 'grok',
    channel: 'grok',
    agentId: 'grok',
    localInspectAgentId: 'grok',
    labelKey: 'relayApi.tabs.grok',
    fallbackLabel: 'Grok'
  },
  {
    id: 'opencode',
    channel: 'openai-compat',
    agentId: 'opencode',
    localInspectAgentId: 'opencode',
    labelKey: 'relayApi.tabs.opencode',
    fallbackLabel: 'OpenCode'
  },
  {
    id: 'minimax-code',
    channel: 'openai-compat',
    agentId: 'minimax-code',
    localInspectAgentId: null,
    labelKey: 'relayApi.tabs.minimax',
    fallbackLabel: 'MiniMax Code'
  },
  {
    id: 'dsh',
    channel: 'openai-compat',
    agentId: 'dsh',
    localInspectAgentId: null,
    labelKey: 'relayApi.tabs.dsh',
    fallbackLabel: 'DeepSeek Harness'
  },
  {
    id: 'copilot',
    channel: 'openai-compat',
    agentId: 'copilot',
    localInspectAgentId: null,
    labelKey: 'relayApi.tabs.copilot',
    fallbackLabel: 'Copilot CLI'
  },
  {
    id: 'pi',
    channel: 'openai-compat',
    agentId: 'pi',
    localInspectAgentId: null,
    labelKey: 'relayApi.tabs.pi',
    fallbackLabel: 'Pi'
  },
  {
    id: 'omp',
    channel: 'openai-compat',
    agentId: 'omp',
    localInspectAgentId: null,
    labelKey: 'relayApi.tabs.omp',
    fallbackLabel: 'Oh My Pi'
  }
] as const satisfies readonly RelayApiTab[]

export type RelayApiTabId = (typeof RELAY_API_TABS)[number]['id']

export const RELAY_TOKEN_FORMAT = new Intl.NumberFormat(undefined, { notation: 'compact' })
