import type { AgentSessionRecord } from '../../../../shared/agent-session/lifecycle/agent-session-record'
import { requireLegacyAgentSessionAccountHome } from '../../../../shared/agent-session/lifecycle/accounts/agent-session-account-home'
import { resolveTuiAgentLaunchEnv } from '../../../../shared/agent-launch/choices/tui-agent-launch-defaults'
import { overlayEnvironmentVariables } from '../../../../shared/shell/launch/environment-overlay'
import { acpLaunchSpecFor } from '../../../acp/launch/acp-launch-registry'
import { getClaudeProfileRouter } from '../../../claude-accounts/profiles/routing/claude-profile-installed-router'
import {
  claudeConfigDirEnvPatch,
  withoutInheritedClaudeConfigDir
} from '../../../claude/structured/launch/claude-config-dir-pin'
import { resolveClaudeStructuredLaunchHome } from '../../../claude/structured/launch/claude-structured-launch-home'
import type { CommitMessageGenerationTarget } from '../../../text-generation/source-control-text-generation-types'
import {
  overlayAgentRelayEnvironment,
  resolveLocalAgentRelayLaunch
} from '../launch/structured-agent-launch-composition'

/** Default naming follows the native account binding; explicit recipes retain CLI routing. */
export async function chatNamingAgentTarget(
  record: AgentSessionRecord,
  cwd: string,
  resolveEnvironment: (agent: string) => Promise<Record<string, string>>,
  settings: Parameters<typeof resolveTuiAgentLaunchEnv>[1]
): Promise<CommitMessageGenerationTarget> {
  const [base, relay] = await Promise.all([
    resolveEnvironment(record.provider),
    resolveLocalAgentRelayLaunch(record.provider)
  ])
  let env = base
  const spec = acpLaunchSpecFor(record.provider)
  if (spec) {
    env = spec.account.environment(record.accountHome, env)
    const deleted = spec.scrubEnvironment?.(env, process.env) ?? []
    const targetEnv: NodeJS.ProcessEnv = { ...env }
    for (const key of deleted) {
      targetEnv[key] = undefined
    }
    return { kind: 'local', cwd, env: overlayAgentRelayEnvironment(targetEnv, relay.env) }
  }
  const home = requireLegacyAgentSessionAccountHome(record.accountHome)
  if (record.provider === 'claude') {
    env = overlayEnvironmentVariables(
      withoutInheritedClaudeConfigDir(env),
      resolveTuiAgentLaunchEnv('claude', settings),
      process.platform
    )
    const path = await resolveClaudeStructuredLaunchHome(getClaudeProfileRouter(), env, home.path)
    const patch = claudeConfigDirEnvPatch(path, { env })
    return {
      kind: 'local',
      cwd,
      env: overlayAgentRelayEnvironment({ CLAUDE_CONFIG_DIR: undefined, ...env, ...patch }, relay.env)
    }
  }
  return {
    kind: 'local',
    cwd,
    env: overlayAgentRelayEnvironment({ ...env, [home.variable]: home.path }, relay.env)
  }
}
