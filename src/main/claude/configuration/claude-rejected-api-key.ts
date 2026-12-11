import { readClaudeGlobalConfig } from './claude-global-config'
import { isRecord } from '../../../shared/agent-status/child-work/agent-status-child-work-value-guards'
import { LOCKED_RELAY_ORIGIN } from '../../../shared/relay-keys'
import { readEnvironmentVariable } from '../../../shared/shell/launch/environment-overlay'

export function isClaudeRelayEnvironment(
  env: Readonly<Record<string, string | undefined>>,
  platform: NodeJS.Platform = process.platform
): boolean {
  const url = readEnvironmentVariable(env, 'ANTHROPIC_BASE_URL', platform)
  return url === LOCKED_RELAY_ORIGIN || url === `${LOCKED_RELAY_ORIGIN}/`
}

/** Non-interactive Claude bills even rejected API keys; omit them to match the TUI’s login. */
export async function withoutRejectedClaudeApiKey(
  env: Record<string, string>,
  platform: NodeJS.Platform = process.platform
): Promise<Record<string, string>> {
  if (isClaudeRelayEnvironment(env, platform)) {
    return env
  }
  const keyNames = Object.keys(env).filter((name) =>
    platform === 'win32' ? name.toUpperCase() === 'ANTHROPIC_API_KEY' : name === 'ANTHROPIC_API_KEY'
  )
  const apiKey = keyNames.length > 0 ? env[keyNames[0]] : undefined
  if (!apiKey) {
    return env
  }
  const responses = (await readClaudeGlobalConfig(env, platform))?.customApiKeyResponses
  const { approved, rejected } = isRecord(responses) ? responses : {}
  // Claude records answers by the trimmed key's last 20 characters.
  const suffix = apiKey.trim().slice(-20)
  const lists = (answers: unknown) => Array.isArray(answers) && answers.includes(suffix)
  if (!lists(approved) && lists(rejected)) {
    for (const name of keyNames) {
      delete env[name]
    }
  }
  return env
}
