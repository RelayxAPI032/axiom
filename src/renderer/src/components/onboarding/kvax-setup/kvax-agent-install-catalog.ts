import type { TuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent'

export type KvaxSetupAgentEntry = {
  id: TuiAgent
  cmd: string
  installCommand: string | null
  docsUrl: string
  managedInstall: boolean
  protocolLabel: string
}

export const KVAX_SETUP_AGENTS: readonly KvaxSetupAgentEntry[] = [
  {
    id: 'claude',
    cmd: 'claude',
    installCommand: 'npm install -g @anthropic-ai/claude-code',
    docsUrl: 'https://code.claude.com/docs',
    managedInstall: true,
    protocolLabel: '/v1/messages'
  },
  {
    id: 'codex',
    cmd: 'codex',
    installCommand: 'npm install -g @openai/codex',
    docsUrl: 'https://github.com/openai/codex',
    managedInstall: true,
    protocolLabel: '/v1/responses'
  },
  {
    id: 'antigravity',
    cmd: 'agy',
    installCommand: null,
    docsUrl: 'https://antigravity.google/docs/getting-started?tab=cli',
    managedInstall: false,
    protocolLabel: '/v1beta/models'
  },
  {
    id: 'gemini',
    cmd: 'gemini',
    installCommand: 'npm install -g @google/gemini-cli',
    docsUrl: 'https://github.com/google-gemini/gemini-cli',
    managedInstall: false,
    protocolLabel: '/v1beta/models'
  },
  {
    id: 'grok',
    cmd: 'grok',
    installCommand: null,
    docsUrl: 'https://x.ai/cli',
    managedInstall: false,
    protocolLabel: '/v1/chat/completions'
  },
  {
    id: 'opencode',
    cmd: 'opencode',
    installCommand: 'npm install -g opencode-ai',
    docsUrl: 'https://opencode.ai/docs/cli/',
    managedInstall: false,
    protocolLabel: '/v1/chat/completions'
  }
]
