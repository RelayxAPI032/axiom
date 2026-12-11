export const SETUP_ENVIRONMENT_IDS = ['node', 'git', 'brew'] as const
export type SetupEnvironmentId = (typeof SETUP_ENVIRONMENT_IDS)[number]

export const SETUP_INSTALL_TARGET_IDS = [
  'env:node',
  'env:git',
  'env:brew',
  'agent:claude',
  'agent:codex',
  'agent:antigravity',
  'agent:gemini',
  'agent:grok',
  'agent:opencode'
] as const
export type SetupInstallTargetId = (typeof SETUP_INSTALL_TARGET_IDS)[number]

export type SetupEnvironmentStatus = {
  id: SetupEnvironmentId
  installed: boolean
  version: string | null
  installCommand: string | null
  canAutoInstall: boolean
  prefersExternalTerminal: boolean
  docsUrl: string
}

export type SetupEnvironmentReport = {
  platform: 'win32' | 'darwin' | 'linux'
  checkedAt: number
  environments: SetupEnvironmentStatus[]
  agentInstallCommands: Record<
    'claude' | 'codex' | 'antigravity' | 'gemini' | 'grok' | 'opencode',
    {
      installCommand: string | null
      canAutoInstall: boolean
      requiresNode: boolean
    }
  >
}

export type SetupInstallEvent =
  | { runId: string; targetId: SetupInstallTargetId; kind: 'started'; command: string }
  | { runId: string; targetId: SetupInstallTargetId; kind: 'output'; chunk: string }
  | {
      runId: string
      targetId: SetupInstallTargetId
      kind: 'exit'
      exitCode: number | null
      ok: boolean
      errorMessage?: string
    }

export type StartSetupInstallResult = {
  runId: string
  targetId: SetupInstallTargetId
  command: string
}
