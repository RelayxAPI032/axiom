import { copyFile, mkdir } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import {
  antigravityChatAuthEnvironment,
  launchAntigravityChatAuth
} from '../../antigravity/antigravity-chat-auth-environment'
import { resolveAcpVersionedSpec } from './acp-launch-version'
import type { McpServer } from '../generated/acp-protocol.generated'
import { botToolsOffInstruction } from '../../bots/bot-launch-tools'
import { withSessionMcpToolsEnv } from '../../mcp-servers/session-mcp-tools'
import { acpSpecRelays } from '../process/acp-relay-work-markers'
import * as launchMcp from './acp-structured-launch-mcp'
import {
  overlayEnvironmentVariables,
  overlayLaunchEnvironment
} from '../../../shared/shell/launch/environment-overlay'

import {
  assertStructuredAgentResolutionCurrent,
  resolveAgainAfterRefreshOnMissingProgram,
  type StructuredAgentCommand
} from '../../native-chat/agent-launch/structured-agent-command-resolution'
// Launch from durable record values for the working directory, pinned account and resume session.

import type { AntigravityChatAuthConfig } from '../../../shared/agent-accounts/antigravity/antigravity-chat-auth-config'
import { agentSessionProviderHandleChainHead } from '../../../shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle'
import type { AgentSessionAccountHome } from '../../../shared/agent-session/lifecycle/accounts/agent-session-account-home'
import type { resolveCliCommand } from '../../../shared/shell/command-resolution/node-cli-command-resolution'
import type { AgentCliVersionReader } from '../../agent-launch/preflight/agent-cli-version-probe'
import {
  resolveLocalAgentRelayLaunch,
  type StructuredAgentLaunchPartResolver
} from '../../runtime/agent-session/launch/structured-agent-launch-composition'
import {
  prepareAntigravitySessionStore,
  resolveAntigravitySessionSlot
} from '../../antigravity/antigravity-session-store'
import { antigravityUserHome } from '../../antigravity/antigravity-chat-user-skills'
import { antigravityOrcaHomeFolder } from '../../antigravity/antigravity-agy-orca-home'
import { requireLegacyAgentSessionAccountHome } from '../../../shared/agent-session/lifecycle/accounts/agent-session-account-home'
import {
  agentArgTerminatorIndex,
  removeAgentArgOption
} from '../../../shared/agent-session/options/launch/agent-session-option-agent-args'
import * as visualsEnv from '../../native-chat/conversation-files/native-chat-visuals-delivery'
import type * as contract from './acp-launch-contract'
import { acpLaunchSpecForAccount, resolveAcpLaunchCommand } from './acp-launch-command'
import { keptRunningProviderRelayPid } from '../../provider-relay/app-provider-relays'
import { homeBeforeFirstTurn } from './acp-launch-home-before-first-turn'
import type { SavedProviderTurnReads } from '../../native-chat/agent-session-journal/journal-provider-turn-saved'
import { resolveAcpLaunchResume } from '../session/start/acp-session-reopen-failure'
import * as skillRoots from './acp-structured-launch-skill-roots'
import { linkedSkillsSection } from '../../native-chat/native-chat-skill-roots'
import { noteManagedServerUse } from '../../node-runtime/managed-runtime-release'
import {
  acpInstructionsLaunchFields,
  acpInstructionsWithVisuals,
  visualsByInstructions,
  type AcpInstructionsLaunchFields
} from './acp-visuals-instructions'
import { withAcpToolFreeFolder } from '../session/acp-tool-free-run'
export { acpProcessEnvironment } from './acp-launch-invocation'

export type AcpStructuredLaunch = StructuredAgentCommand &
  AcpInstructionsLaunchFields &
  contract.AcpSessionStoreLaunchFields & {
    spec: contract.AcpLaunchSpec
    antigravityChatAuth?: AntigravityChatAuthConfig
    args: string[]
    cwd: string
    /** Sealed for spawns; recovery reads use the unsealed agent environment. */
    env: Record<string, string>
    envToDelete: string[]
    fullAccess: boolean
    /** False for read-only/tool-free launches that must not inherit host user overrides. */
    allowUserOverrides?: boolean
    /** A tool-free run (`StructuredAgentLaunchBasis.toolFree`) and the empty folder it starts in. */
    toolFree?: { cwd: string }
    /** The bot's own tools and `spec.ownMcpServers`, opened with each session; absent: none. */
    mcpServers?: McpServer[]
    /** Names of Orca-delivered servers in `mcpServers` (excluding `spec.ownMcpServers`). */
    orcaMcpServerNames?: readonly string[]
    /** Whether this launch runs in a bot home (tracks Antigravity MCP scope even when empty). */
    botScopedMcp?: true
    /** True only when the non-bot host MCP config file and `.orca` directory are absent (`ENOENT`). */
    hostMcpConfigAbsent?: true
    /** Carries grants that end with this app (a bot's tool-relay token), so it can't outlive it. */
    appBoundGrants?: true
    /** `mcpServerSetKey` of the servers Orca delivered, not the agent's own (its config's). */
    toolsKey?: string
    /** The saved model the launch line carries. */
    launchModel?: string
    /** The chat's saved model and effort picks, carried for replacement restoration. */
    intendedOptions?: { model?: string; effort?: string }
    /** See `AcpLaunchInvocation.kept`; `only` also when the login couldn't be prepared for it. */
    kept?: contract.AcpKeptLaunch
    /** Set by the account's preparation (`prepareAcpLaunch`). */
    preparedAccount?: contract.AcpPreparedAccount
    /** The launched program's version, when its check or managed release names it. */
    version?: string
    /** The home this launch runs on (moved home before first turn, else the record's home). */
    accountHome?: AgentSessionAccountHome
    /** The home this launch moved the chat to, which the chat keeps from now on. */
    launchedAccountHome?: AgentSessionAccountHome
    resume: {
      sessionId: string
      key: string
      cursor?: string
      /** True when the head provider handle was adopted from external history (`origin === 'adopted'`). */
      adopted?: true
      /** True when the chat journal durably recorded this provider session as poisoned. */
      poisoned?: boolean
      /** A chat-created session with no exchanged turn may never have been saved. */
      mayBeUnsaved: () => Promise<boolean>
      /** The writer decides which lost conversations still need warning rows. */
      lossKeys: readonly { key: string; reason: string }[]
    } | null
  }

export type AcpStructuredLaunchPartDeps = {
  savedSession: SavedProviderTurnReads
  resolveCommand?: typeof resolveCliCommand
  resolveLaunchArgs?: () => Promise<string[]> | string[]
  homePath?: string
  inheritedEnv?: NodeJS.ProcessEnv
  probeVersion?: AgentCliVersionReader
  dataDirectory: string
} & Pick<skillRoots.AcpLaunchVisualsDeps, 'logger'>

export type {
  AcpLaunchInvocation,
  AcpLaunchInvocationDeps,
  AcpLaunchSettings
} from './acp-launch-invocation'
import {
  resolveAcpLaunchUserOverrides,
  type AcpLaunchInvocation,
  type AcpLaunchInvocationDeps
} from './acp-launch-invocation'

const AGY_HOME_ARGS = [
  '--gemini-dir',
  '--gemini_dir',
  '-gemini-dir',
  '-gemini_dir',
  '--app-data-dir',
  '--app_data_dir',
  '-app-data-dir',
  '-app_data_dir'
] as const

function withAntigravityRelayHome(
  spec: contract.AcpLaunchSpec,
  managedHome: string,
  launchHome: string
): contract.AcpLaunchSpec {
  const discovery = spec.modelDiscovery
  return {
    ...spec,
    authMethod: undefined,
    authMethodBeforeSession: undefined,
    launchAccount: undefined,
    account: { ...spec.account, prepare: undefined },
    args: (options) => [
      ...removeAgentArgOption('antigravity', spec.args(options), AGY_HOME_ARGS, undefined, 'required'),
      '--gemini-dir',
      launchHome,
      '--app-data-dir',
      '.'
    ],
    ...(spec.prepareSessionStore
      ? {
          prepareSessionStore: async (input) => {
            const userHome = antigravityUserHome(input.env)
            const previousHome =
              input.accountHome && antigravityOrcaHomeFolder(input.accountHome)
                ? requireLegacyAgentSessionAccountHome(input.accountHome).path
                : join(userHome, '.gemini')
            const { appDataArg } = resolveAntigravitySessionSlot(
              input.dataDirectory,
              input.sessionId,
              managedHome
            )
            const previousSlot = resolveAntigravitySessionSlot(
              input.dataDirectory,
              input.sessionId,
              previousHome
            )
            const prepared = await prepareAntigravitySessionStore({
              ...input,
              geminiDir: managedHome,
              canonicalAppDataDir: managedHome,
              isOrcaOwnedHome: false,
              userHome,
              isGoogleLogin: false,
              clearOverrideAuthState: false,
              sourceSlotDir: previousSlot.slotDir,
              moveSource: false
            })
            return {
              args: ['--gemini-dir', managedHome, '--app-data-dir', appDataArg],
              commitMigration: prepared.commitMigration,
              discardMigration: prepared.discardMigration
            }
          }
        }
      : {}),
    modelDiscovery:
      discovery.kind === 'session'
        ? {
            ...discovery,
            argsInSessionFolder: async (folder, args) => {
              const home = join(folder, 'relay-home')
              await mkdir(home, { recursive: true, mode: 0o700 })
              await copyFile(join(managedHome, 'settings.json'), join(home, 'settings.json'))
              const kept = removeAgentArgOption(
                'antigravity',
                args,
                AGY_HOME_ARGS,
                undefined,
                'required'
              )
              kept.splice(
                agentArgTerminatorIndex('antigravity', kept),
                0,
                '--gemini-dir',
                home,
                '--app-data-dir',
                '.'
              )
              return kept
            }
          }
        : discovery
  }
}

type RelayAcpLaunchInvocation = AcpLaunchInvocation & {
  relayLaunch: Awaited<ReturnType<typeof resolveLocalAgentRelayLaunch>>
}

/** Resolve chats and probes consistently; optionally refresh once after a missing-program lookup. */
export function resolveAcpLaunchInvocation(
  spec: contract.AcpLaunchSpec,
  accountHome: AgentSessionAccountHome,
  deps: AcpLaunchInvocationDeps
): Promise<RelayAcpLaunchInvocation> {
  return resolveAgainAfterRefreshOnMissingProgram(
    () => readAcpLaunchInvocation(spec, accountHome, deps),
    deps.refreshEnvironmentAfterMiss,
    { env: ({ env }) => env, cwd: deps.resolveWorkingDirectory },
    deps.operation
  )
}

async function readAcpLaunchInvocation(
  agentSpec: contract.AcpLaunchSpec,
  accountHome: AgentSessionAccountHome,
  deps: AcpLaunchInvocationDeps
): Promise<RelayAcpLaunchInvocation> {
  const baseSpec = acpLaunchSpecForAccount(agentSpec, accountHome)
  assertStructuredAgentResolutionCurrent(deps.operation)
  const [base, relayLaunch] = await Promise.all([
    deps.resolveEnvironment(),
    resolveLocalAgentRelayLaunch(baseSpec.agent)
  ])
  assertStructuredAgentResolutionCurrent(deps.operation)
  const env: Record<string, string> = baseSpec.account.environment(
    accountHome,
    overlayEnvironmentVariables(base, deps.resolveLaunchEnv?.(baseSpec.agent), process.platform)
  )
  const commandSettings = deps.resolveCommandSettings?.()
  const relayAuth = baseSpec.agent === 'antigravity' && relayLaunch.apiKey
  const auth = relayAuth
    ? { method: 'gemini-api-key' as const }
    : launchAntigravityChatAuth(baseSpec, commandSettings?.antigravityChatAuth)
  const authenticatedSpec = baseSpec.dialectForAuth
    ? { ...baseSpec, dialect: baseSpec.dialectForAuth(auth) }
    : baseSpec
  let spec = authenticatedSpec
  if (relayAuth && relayLaunch.managedAntigravityDir) {
    const managedHome = relayLaunch.managedAntigravityDir
    const namingHome = env.GEMINI_HOME
    const launchHome =
      !spec.prepareSessionStore &&
      namingHome &&
      dirname(resolve(namingHome)) === resolve(deps.dataDirectory, 'acp-text-task-homes', spec.agent) &&
      /^run-[0-9a-f-]+$/.test(basename(namingHome))
        ? namingHome
        : managedHome
    if (launchHome !== managedHome) {
      await copyFile(join(managedHome, 'settings.json'), join(launchHome, 'settings.json'))
      assertStructuredAgentResolutionCurrent(deps.operation)
    }
    spec = withAntigravityRelayHome(spec, managedHome, launchHome)
  }
  const scrubbed = spec.scrubEnvironment?.(env, deps.inheritedEnv ?? process.env, auth) ?? []
  const authEnv = auth ? await antigravityChatAuthEnvironment(auth, env, relayLaunch) : undefined
  if (auth) {
    assertStructuredAgentResolutionCurrent(deps.operation)
  }
  const resolved = overlayLaunchEnvironment(
    { env, envToDelete: scrubbed },
    process.platform,
    authEnv,
    spec.env,
    relayLaunch.env
  )
  const kept =
    deps.chat !== undefined &&
    acpSpecRelays(spec) &&
    keptRunningProviderRelayPid(deps.chat) !== null
  let invocation: StructuredAgentCommand & { version?: string; kept?: contract.AcpKeptLaunch }
  try {
    invocation = {
      ...resolveAcpLaunchCommand(spec, resolved.env, { ...deps, commandSettings }),
      ...(kept ? { kept: 'running' } : {})
    }
  } catch (error) {
    if (!kept) {
      throw error
    }
    invocation = { command: spec.command, prefixArgs: [], kept: 'only' }
  }
  return {
    ...invocation,
    ...resolved,
    spec,
    relayLaunch,
    ...(auth ? { antigravityChatAuth: auth } : {})
  }
}

export function acpStructuredLaunchPart(
  agentSpec: contract.AcpLaunchSpec,
  deps: AcpStructuredLaunchPartDeps
): StructuredAgentLaunchPartResolver<AcpStructuredLaunch> {
  return withAcpToolFreeFolder(deps, async (basis, identity) => {
    const { record } = basis
    const movedHome = await homeBeforeFirstTurn(agentSpec, record, basis, deps.dataDirectory)
    const accountHome = movedHome ?? record.accountHome
    const invocation = await resolveAcpLaunchInvocation(agentSpec, accountHome, {
      chat: identity.sessionId,
      resolveEnvironment: basis.baseEnvironment,
      resolveLaunchEnv: () => basis.launchEnv(),
      resolveCommandSettings: basis.commandSettings,
      refreshEnvironmentAfterMiss: basis.refreshAfterMissingProgram,
      resolveWorkingDirectory: basis.launchDirectory,
      ...(deps.resolveCommand ? { resolveCommand: deps.resolveCommand } : {}),
      ...(deps.homePath ? { homePath: deps.homePath } : {}),
      ...(deps.inheritedEnv ? { inheritedEnv: deps.inheritedEnv } : {}),
      dataDirectory: deps.dataDirectory
    })
    const { env, envToDelete, command, prefixArgs, spec, antigravityChatAuth, version } = invocation
    noteManagedServerUse(spec.agent, spec.managedRuntime, version)
    const cwd = await basis.launchDirectory()
    const visuals = spec.skillRoots || visualsByInstructions(spec) ? await basis.visuals() : null
    const linked = await basis.linkedSkills()
    // Only a folder with skills: these agents read it once, so a later link reaches them as a list.
    const linkedRoot = linked.projects.length > 0 ? linked.root : null
    const roots = [...(visuals ? [visuals.skill] : []), ...(linkedRoot ? [linkedRoot] : [])]
    // PATH may have changed since chat creation; a kept-only reattach never runs the program.
    const versioned = await resolveAcpVersionedSpec(
      invocation,
      basis,
      { cwd, chat: identity.sessionId, wantVersion: roots.length > 0 },
      deps.probeVersion
    )
    const { probedVersion, launchedVersion, spec: effectiveSpec } = versioned
    const { userArgs, kept, fullAccess, allowUserOverrides } = await resolveAcpLaunchUserOverrides(
      invocation,
      basis,
      deps.resolveLaunchArgs,
      cwd
    )
    const inherited = deps.inheritedEnv ?? process.env
    const skill = await skillRoots.loadAcpSkillRoots(spec, deps, {
      sessionId: identity.sessionId,
      roots,
      visualsRoot: visuals?.skill ?? null,
      version: probedVersion,
      env,
      envToDelete,
      inherited
    })
    const loaded = skill?.loaded ?? []
    const skillLoaded = visuals && loaded.includes(visuals.skill) ? visuals : null
    const afterSkill = overlayLaunchEnvironment({ env, envToDelete }, process.platform, skill?.env)
    const mcp = await launchMcp.loadAcpLaunchMcpInputs(spec, basis, {
      cwd,
      env,
      envToDelete,
      inherited,
      launchedVersion
    })
    const { tools, toolsOff } = mcp
    const unloaded = linkedRoot && loaded.includes(linkedRoot) ? [] : linked.projects
    const own = await basis.instructions(linkedSkillsSection(linked.projects, unloaded))
    const delivered = await acpInstructionsWithVisuals(
      spec,
      deps,
      {
        sessionId: identity.sessionId,
        text: toolsOff ? [own, botToolsOffInstruction(toolsOff)].filter(Boolean).join('\n\n') : own,
        env: skillRoots.childEnvironmentView(afterSkill.env, inherited, afterSkill.envToDelete),
        cwd,
        version: probedVersion
      },
      visuals && !skillLoaded ? visuals : null
    )
    const instructions = delivered.launch
    const visualsLoaded = skillLoaded ?? (delivered.visuals ? visuals : null)
    const launched = overlayLaunchEnvironment(afterSkill, process.platform, instructions?.env)
    const { mcpServers, orcaMcpServerNames, toolsKey } = await launchMcp.resolveAcpLaunchMcpServers(
      spec,
      deps.dataDirectory,
      mcp,
      { cwd, env: launched.env, envToDelete: launched.envToDelete, inherited }
    )
    const head = agentSessionProviderHandleChainHead(record.providerHandleChain)
    // A load restores the conversation's own model, and a stale role there would stop the agent
    // before it opens; resumed chats apply their model through the session instead.
    const model = spec.launchesWithModel && !head ? record.options?.model : undefined
    const args = [
      ...spec.args({ fullAccess, pluginDirs: skill?.pluginDirs ?? [], model }),
      ...userArgs,
      ...(skill?.args ?? []),
      ...(instructions?.args ?? [])
    ]
    return {
      launch: {
        spec: effectiveSpec,
        sessionId: identity.sessionId,
        dataDirectory: deps.dataDirectory,
        ...(antigravityChatAuth ? { antigravityChatAuth } : {}),
        command,
        prefixArgs,
        args: [...prefixArgs, ...args],
        fullAccess,
        ...(allowUserOverrides ? {} : { allowUserOverrides: false }),
        ...acpInstructionsLaunchFields(instructions),
        ...(mcpServers.length > 0 ? { mcpServers } : {}),
        orcaMcpServerNames,
        ...(tools.botId || basis.readOnly ? { botScopedMcp: true as const } : {}),
        ...(tools.hostMcpConfigAbsent && !tools.botId && !basis.readOnly
          ? { hostMcpConfigAbsent: true as const }
          : {}),
        ...(toolsKey ? { toolsKey } : {}),
        // A token this app's tool relay issued for this run ends with it, so the agent does too.
        ...(tools.appBound ? { appBoundGrants: true as const } : {}),
        ...(model ? { launchModel: model } : {}),
        ...(record.options?.model || record.options?.effort
          ? { intendedOptions: { model: record.options.model, effort: record.options.effort } }
          : {}),
        ...(launchedVersion ? { version: launchedVersion } : {}),
        accountHome,
        ...(movedHome ? { launchedAccountHome: movedHome } : {}),
        ...(kept ? { kept } : {}),
        resume: await resolveAcpLaunchResume({
          agent: spec.agent,
          sessionId: identity.sessionId,
          dialect: spec.dialect,
          providerHandleChain: record.providerHandleChain,
          savedSession: deps.savedSession
        })
      },
      env: launchMcp.withDirectBridgedMcpEnv(
        spec,
        visualsEnv.withNativeChatVisualsEnv(
          withSessionMcpToolsEnv(launched.env, tools),
          visualsLoaded
        )
      ),
      relayLaunch: invocation.relayLaunch,
      inheritedEnvToDelete: [
        ...launched.envToDelete,
        ...launchMcp.directBridgedMcpEnvToDelete(spec),
        // An inherited scratch directory belongs to a different chat.
        ...(visualsLoaded ? [] : [visualsEnv.NATIVE_CHAT_SCRATCH_DIR_ENV]),
        visualsEnv.LEGACY_NATIVE_CHAT_VISUALS_DIR_ENV
      ]
    }
  })
}
