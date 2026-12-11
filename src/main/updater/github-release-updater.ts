import { app, BrowserWindow, shell } from 'electron'
import { createWriteStream } from 'node:fs'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import {
  compareAppVersions,
  isValidAppVersion
} from '../../shared/app-lifecycle/identity/app-version'
import { normalizeAutomaticUpdateMode } from '../../shared/updater/automatic-update-mode'
import {
  normalizeTagToVersion,
  type ReleaseBuild,
  type ReleaseChannel
} from '../../shared/updater/release-channel'
import type { UpdateCheckOptions, UpdateStatus } from '../../shared/updater/update-status-types'
import { sanitizeLocalDownloadFilename } from '../ipc/filesystem/downloads/local-download-filename'
import { getTrustedUIRendererWindow } from '../ipc/ui'
import { cancelUnreadResponseBody } from '../lib/unread-response-body'
import type { UpdaterSetupOptions } from './updater-service'
import { formatReleaseBody } from './releases/updater-changelog'
import { fetchGitHubDownload, isTrustedGitHubUrl } from './releases/updater-release-readiness'
import {
  fetchLatestGitHubRelease,
  getGitHubReleasePage,
  listGitHubReleaseBuilds,
  selectWindowsInstaller
} from './releases/updater-release-feed-fetch'

const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000
const INITIAL_BACKGROUND_DELAY_MS = 30_000

type AvailableRelease = {
  version: string
  releaseUrl: string
  assetUrl: string | null
  assetName: string | null
}

export class GitHubReleaseUpdater {
  private currentStatus: UpdateStatus = { state: 'idle' }
  private availableRelease: AvailableRelease | null = null
  private downloadedInstallerPath: string | null = null
  private quittingForUpdate = false
  private nativeInstallStarted = false
  private checkInFlight = false
  private downloadInFlight = false
  private backgroundTimer: ReturnType<typeof setTimeout> | null = null
  private setupOpts: UpdaterSetupOptions | null = null

  private broadcast(channel: string, ...args: [UpdateStatus] | []): void {
    const mainWindow = this.setupOpts?.getMainWindow?.()
    const windows = new Set([mainWindow, ...BrowserWindow.getAllWindows()])
    for (const window of windows) {
      if (window && !window.isDestroyed() && !window.webContents.isDestroyed()) {
        try {
          window.webContents.send(channel, ...args)
        } catch {
          // A renderer can close while Electron is delivering the message.
        }
      }
    }
  }

  private emitStatus(status: UpdateStatus): void {
    this.currentStatus = status
    this.broadcast('updater:status', status)
  }

  setup(mainWindow: BrowserWindow | null, opts?: UpdaterSetupOptions): void {
    this.setupOpts = {
      ...opts,
      getMainWindow:
        opts?.getMainWindow ?? (mainWindow ? () => mainWindow : getTrustedUIRendererWindow)
    }
    this.applyAutomaticUpdatesSetting()
  }

  private isBackgroundChecksEnabled(): boolean {
    const mode = this.setupOpts?.getAutomaticUpdateMode?.()
    return (
      (this.setupOpts?.installMode ?? 'interactive') === 'interactive' &&
      (mode ?? normalizeAutomaticUpdateMode(undefined, this.setupOpts?.getAutomaticUpdates?.())) !==
        'off'
    )
  }

  private scheduleBackgroundCheck(delay: number): void {
    clearTimeout(this.backgroundTimer ?? undefined)
    this.backgroundTimer = null
    if (this.setupOpts && app.isPackaged && this.isBackgroundChecksEnabled()) {
      this.backgroundTimer = setTimeout(() => {
        this.backgroundTimer = null
        void this.checkForUpdates(false)
        this.scheduleBackgroundCheck(CHECK_INTERVAL_MS)
      }, delay)
      this.backgroundTimer.unref?.()
    }
  }

  applyAutomaticUpdatesSetting(): void {
    this.scheduleBackgroundCheck(INITIAL_BACKGROUND_DELAY_MS)
  }

  async checkForUpdates(userInitiated: boolean, options?: UpdateCheckOptions): Promise<void> {
    if (
      this.checkInFlight ||
      this.downloadInFlight ||
      this.quittingForUpdate ||
      (!userInitiated && (!this.isBackgroundChecksEnabled() || this.downloadedInstallerPath))
    ) {
      return
    }
    this.checkInFlight = true
    this.emitStatus({ state: 'checking', userInitiated })
    try {
      const release = await fetchLatestGitHubRelease(options?.includePrerelease === true)
      this.setupOpts?.setLastUpdateCheckAt?.(Date.now())
      const version = release ? normalizeTagToVersion(release.tag_name) : ''
      if (
        !release ||
        !isValidAppVersion(version) ||
        compareAppVersions(version, app.getVersion()) <= 0
      ) {
        this.availableRelease = null
        this.downloadedInstallerPath = null
        this.emitStatus({ state: 'not-available', userInitiated })
        return
      }
      const releaseUrl = getGitHubReleasePage(release, version)
      if (this.downloadedInstallerPath && version === this.availableRelease?.version) {
        this.emitStatus({ state: 'downloaded', version, releaseUrl })
        return
      }
      const asset = selectWindowsInstaller(
        release.assets.filter((entry) => isTrustedGitHubUrl(entry.browser_download_url))
      )
      this.downloadedInstallerPath = null
      this.availableRelease = {
        version,
        releaseUrl,
        assetUrl: asset?.browser_download_url ?? null,
        assetName: asset?.name ?? null
      }
      this.emitStatus({
        state: 'available',
        version,
        releaseUrl,
        changelog: {
          release: {
            title: release.name?.trim() || `Axiom v${version}`,
            description: formatReleaseBody(release.body, version),
            releaseNotesUrl: releaseUrl
          },
          releasesBehind: null
        }
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      this.emitStatus(
        userInitiated
          ? { state: 'error', message, userInitiated, retryable: true }
          : { state: 'idle' }
      )
    } finally {
      this.checkInFlight = false
    }
  }

  async downloadUpdate(): Promise<void> {
    const release = this.availableRelease
    if (
      !release ||
      this.downloadInFlight ||
      this.checkInFlight ||
      this.quittingForUpdate ||
      this.downloadedInstallerPath
    ) {
      return
    }
    const { version, releaseUrl, assetUrl, assetName } = release
    let directory: string | undefined
    this.downloadInFlight = true
    try {
      if (!assetUrl || !assetName) {
        await shell.openExternal(releaseUrl)
        return
      }
      const progress = (percent: number): void =>
        this.emitStatus({ state: 'downloading', percent, version })
      progress(0)
      const root = join(tmpdir(), 'axiom-updates')
      await mkdir(root, { recursive: true })
      directory = await mkdtemp(join(root, 'installer-'))
      const safeName = sanitizeLocalDownloadFilename(assetName)
      const fallbackName = /\.msi$/i.test(assetName) ? 'axiom-setup.msi' : 'axiom-setup.exe'
      const file = join(directory, safeName === 'download' ? fallbackName : safeName)
      const response = await fetchGitHubDownload(assetUrl, AbortSignal.timeout(15 * 60_000))
      if (!response.ok || !response.body) {
        await cancelUnreadResponseBody(response)
        throw new Error(`GitHub installer download returned HTTP ${response.status}.`)
      }
      await pipeline(
        response.body,
        async function* (chunks) {
          const total = Number(response.headers.get('content-length'))
          let received = 0
          let lastPercent = 0
          for await (const chunk of chunks) {
            received += chunk.byteLength
            const percent = total > 0 ? Math.min(100, Math.floor((received * 100) / total)) : 0
            if (percent >= lastPercent + 2) {
              lastPercent = percent
              progress(percent)
            }
            yield chunk
          }
          if (received === 0) {
            throw new Error('GitHub returned an empty installer.')
          }
        },
        createWriteStream(file, { flags: 'wx' })
      )
      this.downloadedInstallerPath = file
      this.emitStatus({ state: 'downloaded', version, releaseUrl })
    } catch (error) {
      if (directory) {
        await rm(directory, { recursive: true, force: true }).catch(() => {})
      }
      this.emitStatus({
        state: 'error',
        failurePhase: 'download',
        version,
        message: error instanceof Error ? error.message : String(error),
        retryable: true,
        userInitiated: true
      })
    } finally {
      this.downloadInFlight = false
    }
  }

  async quitAndInstall(): Promise<void> {
    const path = this.downloadedInstallerPath
    if (this.quittingForUpdate) {
      return
    }
    if (!path || this.checkInFlight) {
      this.broadcast('updater:quitAndInstallAborted')
      return
    }
    this.quittingForUpdate = true
    try {
      await this.setupOpts?.onBeforeQuit?.()
      this.nativeInstallStarted = true
      const openError = await shell.openPath(path)
      if (openError) {
        throw new Error(openError)
      }
      setTimeout(() => app.quit(), 400)
    } catch (error) {
      this.quittingForUpdate = false
      this.nativeInstallStarted = false
      this.broadcast('updater:quitAndInstallAborted')
      this.emitStatus({
        state: 'error',
        failurePhase: 'install',
        version: this.availableRelease?.version,
        message: error instanceof Error ? error.message : String(error),
        retryable: true,
        retryAction: 'install',
        userInitiated: true
      })
    }
  }

  listAvailableReleaseBuilds(channel: ReleaseChannel): Promise<ReleaseBuild[]> {
    return listGitHubReleaseBuilds(channel)
  }

  dismissAvailableUpdate(): void {
    // The renderer persists dismissal, while Settings keeps offering the release.
  }

  dismissNudge(): void {
    // GitHub releases have no campaign IDs.
  }

  getUpdateStatus(): UpdateStatus {
    return this.currentStatus
  }

  isQuittingForUpdate(): boolean {
    return this.quittingForUpdate
  }

  isNativeUpdateInstallUnderWay(): boolean {
    return this.nativeInstallStarted
  }
}
