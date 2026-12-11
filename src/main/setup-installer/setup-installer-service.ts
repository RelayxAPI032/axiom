import { execFile, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import type { Readable } from 'node:stream'
import { signalProcessTree } from '@orca/process-host/process-tree-termination'
import { resolveWindowsPathExecutable } from '@orca/process-host/windows-path-executable'
import { BrowserWindow } from 'electron'
import {
  SETUP_ENVIRONMENT_IDS,
  SETUP_INSTALL_TARGET_IDS,
  type SetupEnvironmentReport,
  type SetupInstallEvent,
  type SetupInstallTargetId,
  type StartSetupInstallResult
} from '../../shared/setup-installer'
import { terminalSafe } from '../../shared/terminal/output/terminal-safe-text'
import {
  advanceTerminalEscapeBoundary,
  extractPartialEscapeTail,
  skipOpenEscapeContinuation
} from '../../shared/terminal/protocol/escape/terminal-partial-escape-tail'
import { isBackgroundLaunch } from '../window/activation/foreground-activation-policy'
import {
  buildAugmentedEnv,
  downloadWindowsInstaller,
  launchDetached,
  launchWindowsTerminal,
  probe,
  probeMacGit,
  resolveInstallSpec,
  resolveWindowsNpm,
  windowsPowerShell,
  type InstallExec,
  type InstallSpec,
  type SetupPlatform
} from './setup-installer-catalog'

const INSTALL_TIMEOUT_MS = 10 * 60_000
const activeRuns = new Map<SetupInstallTargetId, AbortController>()

function setupPlatform(): SetupPlatform {
  const { platform } = process
  if (platform === 'win32' || platform === 'darwin' || platform === 'linux') {
    return platform
  }
  throw new Error('Setup installation is unavailable on this platform.')
}

export function requireSetupInstallTarget(raw: unknown): SetupInstallTargetId {
  const targetId = SETUP_INSTALL_TARGET_IDS.find((candidate) => candidate === raw)
  if (!targetId) {
    throw new Error('Unknown setup install target.')
  }
  return targetId
}

export async function detectEnvironments(): Promise<SetupEnvironmentReport> {
  const platform = setupPlatform()
  const env = buildAugmentedEnv(platform)
  const probeVersion = (name: string) => {
    const command = platform === 'win32' ? resolveWindowsPathExecutable(`${name}.exe`, env) : name
    return probe({ command, args: ['--version'] }, env)
  }
  const [node, npm, git, brew] = await Promise.all([
    probeVersion('node'),
    platform === 'win32'
      ? resolveWindowsNpm(['--version'], env).then((exec) => probe(exec, env))
      : probeVersion('npm'),
    platform === 'darwin' ? probeMacGit(env) : probeVersion('git'),
    platform === 'darwin' ? probeVersion('brew') : null
  ])
  const versions = { node, git, brew }
  const ids = SETUP_ENVIRONMENT_IDS.filter((id) => id !== 'brew' || platform === 'darwin')
  const environments = ids.map((id) => {
    const { installCommand, exec, prefersExternalTerminal, docsUrl } = resolveInstallSpec(
      `env:${id}`,
      platform,
      Boolean(brew)
    )
    return {
      id,
      installed: versions[id] !== null && (id !== 'node' || npm !== null),
      version: versions[id],
      installCommand,
      canAutoInstall: exec !== null,
      prefersExternalTerminal,
      docsUrl
    }
  })
  const agentInstall = (id: `agent:${keyof SetupEnvironmentReport['agentInstallCommands']}`) => {
    const { installCommand, exec, requiresNode } = resolveInstallSpec(id, platform, Boolean(brew))
    return { installCommand, canAutoInstall: exec !== null, requiresNode }
  }
  return {
    platform,
    checkedAt: Date.now(),
    environments,
    agentInstallCommands: {
      claude: agentInstall('agent:claude'),
      codex: agentInstall('agent:codex'),
      antigravity: agentInstall('agent:antigravity'),
      gemini: agentInstall('agent:gemini'),
      grok: agentInstall('agent:grok'),
      opencode: agentInstall('agent:opencode')
    }
  }
}

async function resolveTarget(targetId: SetupInstallTargetId) {
  const platform = setupPlatform()
  const env = buildAugmentedEnv(platform)
  const hasBrew =
    platform === 'darwin' &&
    (targetId === 'env:node' || targetId === 'env:git') &&
    Boolean(await probe({ command: 'brew', args: ['--version'] }, env))
  return { platform, env, spec: resolveInstallSpec(targetId, platform, hasBrew) }
}

function broadcast(event: SetupInstallEvent): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed() && !window.webContents.isDestroyed()) {
      window.webContents.send('setupInstaller:event', event)
    }
  }
}

function streamOutput(stream: Readable, run: StartSetupInstallResult): void {
  let escape = ''
  stream.setEncoding('utf8').on('data', (data: string) => {
    const chunk = skipOpenEscapeContinuation(escape, data)
    const tail = extractPartialEscapeTail(chunk)
    escape = tail
      ? advanceTerminalEscapeBoundary('', tail)
      : advanceTerminalEscapeBoundary(escape, data)
    // The tail scanner normalizes 8-bit escape introducers to their two-byte form.
    const end = chunk.length - (chunk.endsWith(tail) ? tail.length : tail.length - 1)
    const plain = terminalSafe(chunk.slice(0, end))
    if (plain) {
      broadcast({ runId: run.runId, targetId: run.targetId, kind: 'output', chunk: plain })
    }
  })
}

function spawnInstall(
  exec: InstallExec,
  env: NodeJS.ProcessEnv,
  stop: AbortSignal,
  run: StartSetupInstallResult
): Promise<number | null> {
  stop.throwIfAborted()
  return new Promise((resolve, reject) => {
    const child = spawn(exec.command, exec.args, {
      cwd: homedir(),
      env,
      shell: exec.shell ?? false,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      detached: process.platform !== 'win32'
    })
    let failure: Error | undefined
    let escalation: ReturnType<typeof setTimeout> | undefined
    const forceStop = () =>
      void signalProcessTree(child, 'SIGKILL').finally(() => {
        child.stdout.destroy()
        child.stderr.destroy()
      })
    const abort = () => {
      void signalProcessTree(child)
      escalation = setTimeout(forceStop, 1_500)
    }
    stop.addEventListener('abort', abort, { once: true })
    streamOutput(child.stdout, run)
    streamOutput(child.stderr, run)
    child.on('error', (error) => {
      failure = error
    })
    child.once('close', (code) => {
      clearTimeout(escalation)
      stop.removeEventListener('abort', abort)
      if (stop.aborted) {
        reject(stop.reason)
      } else if (failure) {
        reject(failure)
      } else {
        resolve(code)
      }
    })
  })
}

async function executeInstall(
  run: StartSetupInstallResult,
  exec: NonNullable<InstallSpec['exec']>,
  env: NodeJS.ProcessEnv,
  controller: AbortController
): Promise<void> {
  const { runId, targetId, command } = run
  const timer = setTimeout(
    () => controller.abort(new Error('Installation timed out after 10 minutes.')),
    INSTALL_TIMEOUT_MS
  )
  let cleanup: (() => Promise<void>) | undefined
  let exitCode: number | null = null
  let errorMessage: string | undefined
  try {
    broadcast({ runId, targetId, kind: 'started', command })
    controller.signal.throwIfAborted()
    if (exec === 'windows-antigravity') {
      const download = await downloadWindowsInstaller(controller.signal)
      cleanup = download.cleanup
      exec = { command: windowsPowerShell(env), args: ['-NoProfile', '-File', download.scriptPath] }
    } else if (process.platform === 'win32') {
      exec =
        exec.command === 'npm'
          ? await resolveWindowsNpm(exec.args, env)
          : { ...exec, command: resolveWindowsPathExecutable(exec.command, env) }
    }
    const installEnv = targetId === 'env:brew' ? { ...env, NONINTERACTIVE: '1' } : env
    exitCode = await spawnInstall(exec, installEnv, controller.signal, run)
    if (exitCode === null) {
      errorMessage = 'The installer stopped without reporting an exit code.'
    }
  } catch (error) {
    const reason = controller.signal.aborted ? controller.signal.reason : error
    errorMessage = reason instanceof Error ? reason.message : String(reason)
  } finally {
    clearTimeout(timer)
    await cleanup?.().catch(() => {})
    activeRuns.delete(targetId)
    broadcast({ runId, targetId, kind: 'exit', exitCode, ok: exitCode === 0, errorMessage })
  }
}

export async function runInstall(targetId: SetupInstallTargetId): Promise<StartSetupInstallResult> {
  requireSetupInstallTarget(targetId)
  if (activeRuns.has(targetId)) {
    throw new Error('An installation is already running for this target.')
  }
  const controller = new AbortController()
  activeRuns.set(targetId, controller)
  try {
    const {
      env,
      spec: { exec, installCommand: command }
    } = await resolveTarget(targetId)
    if (!exec || !command) {
      throw new Error('Automatic installation is unavailable for this target.')
    }
    if (exec !== 'windows-antigravity' && exec.command === 'xcode-select' && isBackgroundLaunch()) {
      throw new Error('The Git installer requires an interactive desktop session.')
    }
    const run = { runId: randomUUID(), targetId, command }
    setImmediate(() => void executeInstall(run, exec, env, controller))
    return run
  } catch (error) {
    activeRuns.delete(targetId)
    throw error
  }
}

export async function cancelInstall(targetId: SetupInstallTargetId): Promise<void> {
  requireSetupInstallTarget(targetId)
  activeRuns.get(targetId)?.abort(new Error('Installation cancelled.'))
}

export async function openInSystemTerminal(
  targetId: SetupInstallTargetId
): Promise<{ ok: boolean; command: string }> {
  requireSetupInstallTarget(targetId)
  const { platform, env, spec } = await resolveTarget(targetId)
  const command = spec.installCommand ?? ''
  if (!command || isBackgroundLaunch()) {
    return { ok: false, command }
  }
  if (platform === 'darwin') {
    const ok = await new Promise<boolean>((resolve) => {
      const script = `tell application "Terminal" to do script ${JSON.stringify(command)}`
      execFile(
        'osascript',
        ['-e', 'tell application "Terminal" to activate', '-e', script],
        { env },
        (error) => resolve(!error)
      )
    })
    return { ok, command }
  }
  if (platform === 'win32') {
    return { ok: await launchWindowsTerminal(spec, command, env), command }
  }
  const args = ['/bin/bash', '-lc', command]
  const ok =
    (await launchDetached('x-terminal-emulator', ['-e', ...args], env)) ||
    (await launchDetached('gnome-terminal', ['--', ...args], env))
  return { ok, command }
}
