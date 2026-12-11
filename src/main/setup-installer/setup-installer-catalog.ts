import { execFile, spawn } from 'node:child_process'
import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { posix, win32 } from 'node:path'
import { resolveWindowsPathExecutableIfPresent } from '@orca/process-host/windows-path-executable'
import { net } from 'electron'
import type {
  SetupEnvironmentReport,
  SetupEnvironmentId,
  SetupInstallTargetId as TargetId
} from '../../shared/setup-installer'
import { getSystem32ExePath } from '../windows/windows-command-paths'

export type SetupPlatform = SetupEnvironmentReport['platform']
export type InstallExec = { command: string; args: string[]; shell?: true }
export type InstallSpec = {
  installCommand: string | null
  exec: InstallExec | 'windows-antigravity' | null
  requiresNode: boolean
  prefersExternalTerminal: boolean
}

type EnvSpec = InstallSpec & { docsUrl: string }
type EnvTarget = `env:${SetupEnvironmentId}`

const HOMEBREW_SCRIPT = 'https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh'
const ANTIGRAVITY_SCRIPT = 'https://antigravity.google/cli/install'
const PROBE_TIMEOUT_MS = 4_000
const ENVIRONMENT_DOCS = {
  'env:node': 'https://nodejs.org/',
  'env:git': 'https://git-scm.com/downloads',
  'env:brew': 'https://brew.sh/'
}

export function probe(exec: InstallExec, env: NodeJS.ProcessEnv): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(
      exec.command,
      exec.args,
      { env, cwd: homedir(), shell: exec.shell, timeout: PROBE_TIMEOUT_MS, windowsHide: true },
      (error, stdout) => resolve(error ? null : stdout.trim() || null)
    )
  })
}

export async function probeMacGit(env: NodeJS.ProcessEnv): Promise<string | null> {
  const git = await probe({ command: '/usr/bin/which', args: ['git'] }, env)
  // Apple's Git stub can show an installation dialog on a fresh system.
  const isStub = git === '/usr/bin/git'
  const tools = isStub
    ? await probe({ command: '/usr/bin/xcode-select', args: ['--print-path'] }, env)
    : null
  return git && (!isStub || tools) ? probe({ command: git, args: ['--version'] }, env) : null
}

export function buildAugmentedEnv(platform: SetupPlatform): NodeJS.ProcessEnv {
  const env = { ...process.env }
  if (platform === 'linux') {
    return env
  }
  if (platform === 'darwin') {
    const home = homedir()
    env.PATH = [
      env.PATH,
      '/opt/homebrew/bin',
      '/usr/local/bin',
      posix.join(home, '.local/bin'),
      posix.join(home, '.npm-global/bin')
    ]
      .filter(Boolean)
      .join(posix.delimiter)
    return env
  }
  const pathKeys = Object.keys(env)
    .filter((key) => key.toLowerCase() === 'path')
    .sort()
  const pathKey = pathKeys[0] ?? 'Path'
  const { APPDATA, LOCALAPPDATA, ProgramFiles } = process.env
  env[pathKey] = [
    env[pathKey],
    APPDATA && win32.join(APPDATA, 'npm'),
    LOCALAPPDATA && win32.join(LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links'),
    ProgramFiles && win32.join(ProgramFiles, 'nodejs'),
    ProgramFiles && win32.join(ProgramFiles, 'Git', 'cmd')
  ]
    .filter(Boolean)
    .join(win32.delimiter)
  for (const key of pathKeys.slice(1)) {
    delete env[key]
  }
  return env
}

function spec(
  installCommand: string | null,
  exec: InstallSpec['exec'],
  requiresNode = false,
  prefersExternalTerminal = false
): InstallSpec {
  return { installCommand, exec, requiresNode, prefersExternalTerminal }
}

function winget(packageId: string): InstallSpec {
  const args = ['install', '--id', packageId, '-e', '--source', 'winget']
  return spec(`winget ${args.join(' ')}`, {
    command: 'winget.exe',
    args: [...args, '--accept-package-agreements', '--accept-source-agreements']
  })
}

function npm(packageName: string): InstallSpec {
  const args = ['install', '-g', packageName]
  return spec(`npm ${args.join(' ')}`, { command: 'npm', args }, true)
}

function bashInstaller(url: string): InstallSpec {
  const command = `curl -fsSL ${url} | bash`
  return spec(command, { command: '/bin/bash', args: ['-o', 'pipefail', '-lc', command] })
}

function resolveEnvironmentSpec(id: EnvTarget, os: SetupPlatform, hasBrew: boolean): EnvSpec {
  const docsUrl = ENVIRONMENT_DOCS[id]
  if (os === 'linux' || (os === 'win32' && id === 'env:brew')) {
    return { ...spec(null, null), docsUrl }
  }
  if (os === 'win32') {
    return { ...winget(id === 'env:node' ? 'OpenJS.NodeJS.LTS' : 'Git.Git'), docsUrl }
  }
  if (id === 'env:brew') {
    const download = `curl -fsSL ${HOMEBREW_SCRIPT}`
    const script = `installer="$(${download})" && /bin/bash -c "$installer"`
    const exec = { command: '/bin/bash', args: ['-c', script] }
    return { ...spec(`/bin/bash -c "$(${download})"`, exec, false, true), docsUrl }
  }
  if (id === 'env:git' && !hasBrew) {
    const exec = { command: 'xcode-select', args: ['--install'] }
    return { ...spec('xcode-select --install', exec, false, true), docsUrl }
  }
  const formula = id === 'env:node' ? 'node' : 'git'
  const exec = hasBrew ? { command: 'brew', args: ['install', formula] } : null
  return { ...spec(`brew install ${formula}`, exec), docsUrl }
}

export function resolveInstallSpec(id: EnvTarget, os: SetupPlatform, hasBrew: boolean): EnvSpec
export function resolveInstallSpec(id: TargetId, os: SetupPlatform, hasBrew: boolean): InstallSpec
export function resolveInstallSpec(
  targetId: TargetId,
  platform: SetupPlatform,
  hasBrew: boolean
): InstallSpec {
  switch (targetId) {
    case 'env:node':
    case 'env:git':
    case 'env:brew':
      return resolveEnvironmentSpec(targetId, platform, hasBrew)
    case 'agent:claude':
      return npm('@anthropic-ai/claude-code')
    case 'agent:codex':
      return npm('@openai/codex')
    case 'agent:gemini':
      return npm('@google/gemini-cli')
    case 'agent:grok':
      return npm('@xai-official/grok')
    case 'agent:opencode':
      return platform === 'win32'
        ? npm('opencode-ai')
        : bashInstaller('https://opencode.ai/install')
    case 'agent:antigravity':
      return platform === 'win32'
        ? spec(`irm ${ANTIGRAVITY_SCRIPT}.ps1 | iex`, 'windows-antigravity')
        : bashInstaller(`${ANTIGRAVITY_SCRIPT}.sh`)
  }
}

export async function resolveWindowsNpm(
  args: string[],
  env: NodeJS.ProcessEnv
): Promise<InstallExec> {
  const node = resolveWindowsPathExecutableIfPresent('node.exe', env)
  if (node) {
    const cli = win32.join(win32.dirname(node), 'node_modules', 'npm', 'bin', 'npm-cli.js')
    if (
      await stat(cli).then(
        (entry) => entry.isFile(),
        () => false
      )
    ) {
      return { command: node, args: [cli, ...args] }
    }
  }
  return { command: 'npm.cmd', args, shell: true }
}

export function windowsPowerShell(env: NodeJS.ProcessEnv): string {
  return getSystem32ExePath(win32.join('WindowsPowerShell', 'v1.0', 'powershell.exe'), env)
}

export async function downloadWindowsInstaller(signal: AbortSignal, interactive = false) {
  const directory = await mkdtemp(win32.join(tmpdir(), 'orca-setup-'))
  const cleanup = () => rm(directory, { recursive: true, force: true })
  try {
    const response = await net.fetch(`${ANTIGRAVITY_SCRIPT}.ps1`, { signal })
    if (!response.ok) {
      throw new Error(`Antigravity installer download failed (HTTP ${response.status}).`)
    }
    const scriptPath = win32.join(directory, 'install.ps1')
    await writeFile(scriptPath, new Uint8Array(await response.arrayBuffer()))
    if (!interactive) {
      return { scriptPath, cleanup }
    }
    const launcherPath = win32.join(directory, 'launch.ps1')
    // Windows Terminal may hand the command off and exit before the script runs.
    const launcher = [
      "$installer = Join-Path $PSScriptRoot 'install.ps1'",
      'try { & $installer } finally {',
      '  Remove-Item -LiteralPath $installer, $PSCommandPath',
      '  Remove-Item -LiteralPath $PSScriptRoot',
      '}'
    ].join('\r\n')
    await writeFile(launcherPath, launcher)
    return { scriptPath: launcherPath, cleanup }
  } catch (error) {
    await cleanup().catch(() => {})
    throw error
  }
}

export function launchDetached(
  command: string,
  args: string[],
  env: NodeJS.ProcessEnv
): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd: homedir(),
      env,
      detached: true,
      stdio: 'ignore',
      windowsHide: false
    })
    child.once('error', () => resolve(false))
    child.once('spawn', () => {
      child.unref()
      resolve(true)
    })
  })
}

export async function launchWindowsTerminal(
  install: InstallSpec,
  command: string,
  env: NodeJS.ProcessEnv
): Promise<boolean> {
  let download: Awaited<ReturnType<typeof downloadWindowsInstaller>> | undefined
  let ok = false
  try {
    const powershell = windowsPowerShell(env)
    const args = ['-NoLogo', '-NoProfile', '-NoExit']
    if (install.exec === 'windows-antigravity') {
      download = await downloadWindowsInstaller(AbortSignal.timeout(30_000), true)
      args.push('-File', download.scriptPath)
    } else {
      const nativeCommand = install.requiresNode
        ? command.replace(/^npm install -g (.+)$/, "npm.cmd install -g '$1'")
        : command
      args.push('-Command', nativeCommand)
    }
    const terminal = resolveWindowsPathExecutableIfPresent('wt.exe', env)
    ok =
      (terminal !== null &&
        (await launchDetached(terminal, ['-w', 'new', 'new-tab', powershell, ...args], env))) ||
      (await launchDetached(powershell, args, env))
    return ok
  } finally {
    if (!ok) {
      await download?.cleanup().catch(() => {})
    }
  }
}
