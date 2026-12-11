import type { SetupInstallTargetId } from '../../../../../shared/setup-installer'

type AgentInstallTargetId = Extract<SetupInstallTargetId, `agent:${string}`>
type SetupAgentId = AgentInstallTargetId extends `agent:${infer Id}` ? Id : never

export type KvaxSetupAgentEntry = {
  id: SetupAgentId
  installTargetId: AgentInstallTargetId
  cmd: string
  installCommand: string
  docsUrl: string
  managedInstall: boolean
  protocolLabel: string
}

export const KVAX_SETUP_AGENTS: readonly KvaxSetupAgentEntry[] = [
  {
    id: 'claude',
    installTargetId: 'agent:claude',
    cmd: 'claude',
    installCommand: 'npm install -g @anthropic-ai/claude-code',
    docsUrl: 'https://code.claude.com/docs',
    managedInstall: true,
    protocolLabel: '/v1/messages'
  },
  {
    id: 'codex',
    installTargetId: 'agent:codex',
    cmd: 'codex',
    installCommand: 'npm install -g @openai/codex',
    docsUrl: 'https://github.com/openai/codex',
    managedInstall: true,
    protocolLabel: '/v1/responses'
  },
  {
    id: 'antigravity',
    installTargetId: 'agent:antigravity',
    cmd: 'agy',
    installCommand: 'curl -fsSL https://antigravity.google/cli/install.sh | bash',
    docsUrl: 'https://antigravity.google/docs/getting-started?tab=cli',
    managedInstall: false,
    protocolLabel: '/v1beta/models'
  },
  {
    id: 'gemini',
    installTargetId: 'agent:gemini',
    cmd: 'gemini',
    installCommand: 'npm install -g @google/gemini-cli',
    docsUrl: 'https://github.com/google-gemini/gemini-cli',
    managedInstall: false,
    protocolLabel: '/v1beta/models'
  },
  {
    id: 'grok',
    installTargetId: 'agent:grok',
    cmd: 'grok',
    installCommand: 'npm install -g @xai-official/grok',
    docsUrl: 'https://x.ai/cli',
    managedInstall: false,
    protocolLabel: '/v1/chat/completions'
  },
  {
    id: 'opencode',
    installTargetId: 'agent:opencode',
    cmd: 'opencode',
    installCommand: 'npm install -g opencode-ai',
    docsUrl: 'https://opencode.ai/docs/cli/',
    managedInstall: false,
    protocolLabel: '/v1/chat/completions'
  }
]
