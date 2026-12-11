import type { BrowserWindow } from 'electron'
import {
  APP_UPDATES_ENABLED,
  type AutomaticUpdateMode
} from '../../shared/updater/automatic-update-mode'
import type {
  LinuxPackageInstallInstructions,
  UpdateCheckOptions,
  UpdateStatus
} from '../../shared/updater/update-status-types'
import type {
  RemoteServerUpdateInstallOptions,
  RemoteServerUpdateInstallResult,
  RemoteServerUpdaterSnapshot,
  RemoteServerUpdateSupport
} from '../../shared/remote-runtime/host-catalog/remote-server-update'
import type { ReleaseBuild, ReleaseChannel } from '../../shared/updater/release-channel'
import type { ReleaseBuildListOptions } from './releases/updater-release-build-cache'
import { UpdaterSetup } from './lifecycle/updater-setup'
import type { TeamRestartOptions } from './lifecycle/updater-required-restart'
import type { PreQuitCleanupFailureMode, UpdateInstallMode } from './lifecycle/updater-state'
import type { TeamUpdatePolicy } from './releases/updater-release-policy'
import { setDesktopReportUpdateStatus } from '../orca-profiles/cloud-auth/desktop-client-report'
import { GitHubReleaseUpdater } from './github-release-updater'
import { registerUpdaterService } from './updater-service-slot'

export type UpdaterSetupOptions = {
  getMainWindow?: () => BrowserWindow | null
  getLastUpdateCheckAt?: () => number | null
  onBeforeQuit?: () => void | Promise<void>
  setLastUpdateCheckAt?: (timestamp: number) => void
  getPendingUpdateNudgeId?: () => string | null
  getDismissedUpdateNudgeId?: () => string | null
  setPendingUpdateNudgeId?: (id: string | null) => void
  setDismissedUpdateNudgeId?: (id: string | null) => void
  getReleaseChannelOverride?: () => ReleaseChannel | null
  getTeamUpdatePolicy?: () => TeamUpdatePolicy | undefined
  onTeamUpdatePolicyChanged?: (listener: () => void) => void
  teamRestart?: TeamRestartOptions
  getUpdateDelayDays?: () => number
  getAutomaticUpdateMode?: () => AutomaticUpdateMode
  getAutomaticUpdates?: () => boolean
  installMode?: UpdateInstallMode
  onBeforeQuitFailure?: PreQuitCleanupFailureMode
}

const updater = new UpdaterSetup()
const githubUpdater = new GitHubReleaseUpdater()
let remoteSetupOptions: UpdaterSetupOptions | null = null

function ensureRemoteUpdaterConfigured(): void {
  if (remoteSetupOptions) {
    updater.setupAutoUpdater(null, remoteSetupOptions, true)
    remoteSetupOptions = null
  }
}

setDesktopReportUpdateStatus(getUpdateStatus)
registerUpdaterService({
  getUpdateStatus,
  isQuittingForUpdate,
  isNativeUpdateInstallUnderWay,
  applyTeamPolicyBeforeQuit,
  applyAutomaticUpdatesSetting
})

export function resolveUpdateInstallMode(isServeMode: boolean): UpdateInstallMode {
  return updater.resolveUpdateInstallMode(isServeMode)
}

export function getUpdateStatus(): UpdateStatus {
  return githubUpdater.getUpdateStatus()
}

export function getRemoteServerUpdateSupport(): RemoteServerUpdateSupport {
  ensureRemoteUpdaterConfigured()
  return updater.getRemoteServerUpdateSupport()
}

export function getRemoteServerUpdaterSnapshot(runtimeId: string): RemoteServerUpdaterSnapshot {
  ensureRemoteUpdaterConfigured()
  return updater.getRemoteServerUpdaterSnapshot(runtimeId)
}

export function checkForRemoteServerUpdate(
  runtimeId: string,
  options?: UpdateCheckOptions
): RemoteServerUpdaterSnapshot {
  if (!APP_UPDATES_ENABLED) {
    return {
      ...updater.getRemoteServerUpdaterSnapshot(runtimeId),
      status: { state: 'not-available', userInitiated: true }
    }
  }
  ensureRemoteUpdaterConfigured()
  return updater.checkForRemoteServerUpdate(runtimeId, options)
}

export function downloadRemoteServerUpdate(runtimeId: string): RemoteServerUpdaterSnapshot {
  ensureRemoteUpdaterConfigured()
  return updater.downloadRemoteServerUpdate(runtimeId)
}

export function installRemoteServerUpdate(
  runtimeId: string,
  options?: RemoteServerUpdateInstallOptions
): RemoteServerUpdateInstallResult {
  ensureRemoteUpdaterConfigured()
  return updater.installRemoteServerUpdate(runtimeId, options)
}

export function checkForUpdates(): void {
  if (APP_UPDATES_ENABLED) {
    void githubUpdater.checkForUpdates(false)
  }
}

export function checkForUpdatesFromMenu(options?: UpdateCheckOptions): void {
  if (APP_UPDATES_ENABLED) {
    void githubUpdater.checkForUpdates(true, options)
  }
}

export function applyAutomaticUpdatesSetting(): void {
  githubUpdater.applyAutomaticUpdatesSetting()
}

export function downloadUpdate(): void {
  void githubUpdater.downloadUpdate()
}

export function quitAndInstall(): void {
  void githubUpdater.quitAndInstall()
}

export function snoozeRequiredUpdate(): Promise<void> {
  return updater.snoozeRequiredUpdate()
}

export function isQuittingForUpdate(): boolean {
  return githubUpdater.isQuittingForUpdate() || updater.isQuittingForUpdate()
}

export function isNativeUpdateInstallUnderWay(): boolean {
  return githubUpdater.isNativeUpdateInstallUnderWay() || updater.isNativeUpdateInstallUnderWay()
}

export function applyTeamPolicyBeforeQuit(): void {
  updater.applyTeamPolicyBeforeQuit()
}

export async function getLinuxPackageInstallInstructions(): Promise<LinuxPackageInstallInstructions> {
  return updater.getLinuxPackageInstallInstructions()
}

export async function showLinuxPackage(): Promise<void> {
  return updater.showLinuxPackage()
}

export async function listAvailableReleaseBuilds(
  channel: ReleaseChannel,
  _options?: ReleaseBuildListOptions
): Promise<ReleaseBuild[]> {
  if (!APP_UPDATES_ENABLED) {
    return []
  }
  return githubUpdater.listAvailableReleaseBuilds(channel)
}

export function dismissNudge(): void {
  githubUpdater.dismissNudge()
}

export function dismissAvailableUpdate(): void {
  githubUpdater.dismissAvailableUpdate()
}

export function setupAutoUpdater(
  mainWindow: BrowserWindow | null,
  opts?: UpdaterSetupOptions
): void {
  githubUpdater.setup(mainWindow, opts)
  remoteSetupOptions = { ...opts, getMainWindow: () => null, getAutomaticUpdateMode: () => 'off' }
}
