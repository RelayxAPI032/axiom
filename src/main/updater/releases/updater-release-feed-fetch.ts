import { app, net } from 'electron'
import { createWriteStream } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import {
  MAIN_RELEASE_REPO as GITHUB_REPO,
  findInstallerAssetName,
  getReleaseNotesUrlForVersion,
  getVersionChannel,
  normalizeTagToVersion,
  sortReleaseBuildsNewestFirst,
  type ReleaseBuild,
  type ReleaseChannel
} from '../../../shared/updater/release-channel'
import { cancelUnreadResponseBody } from '../../lib/unread-response-body'
import { CHANGELOG_URL } from './updater-changelog'
import { compareVersions, isValidVersion } from './updater-fallback'
import { raceWithAbort, type DatedReleaseTag } from './updater-release-delay'
import {
  FETCH_TIMEOUT_MS,
  fetchGitHubDownload,
  isTrustedGitHubUrl
} from './updater-release-readiness'

const ATOM_FEED_URL = 'https://github.com/RelayxAPI032/axiom/releases.atom'
const RELEASES_API_BASE = `https://api.github.com/repos/${GITHUB_REPO}`
// Atom includes stable and prerelease tags without channel filtering.
const ENTRY_RE = /<entry>([\s\S]*?)<\/entry>/g
const TAG_HREF_RE = /href="https:\/\/github\.com\/RelayxAPI032\/axiom\/releases\/tag\/([^"]+)"/i
const ENTRY_UPDATED_RE = /<updated>([^<]+)<\/updated>/
// Why: the feed is ~3 MB uncompressed and GitHub can take seconds to render it, so a total 5 s
// deadline failed slow links mid-body (#55015). Only a body stall fails fast; retries and the
// slow first byte all share the cap, which bounds the update check.
const FEED_TOTAL_TIMEOUT_MS = 15_000
const FEED_MAX_ATTEMPTS = 3
let inFlightFeedFetch: Promise<DatedReleaseTag[] | null> | null = null

export type GitHubReleaseAsset = { name: string; browser_download_url: string }
export type GitHubRelease = {
  tag_name: string
  name?: string | null
  body?: string | null
  html_url?: string
  draft: boolean
  prerelease: boolean
  published_at?: string | null
  assets: GitHubReleaseAsset[]
}

const INSTALLER_ARCH_LABELS: Partial<Record<typeof process.arch, string>> = {
  x64: '(?:x64|amd64)',
  ia32: '(?:ia32|x86)'
}

function selectWindowsInstaller(
  assets: GitHubReleaseAsset[],
  archPattern: RegExp
): GitHubReleaseAsset | undefined {
  const msiAssets = assets.filter(({ name }) => /\.msi$/i.test(name))
  const exact = (name: string): GitHubReleaseAsset | undefined =>
    msiAssets.find((asset) => asset.name.toLowerCase() === name)
  return (
    (process.arch === 'arm64' ? exact('axiom-windows-setup-arm64.msi') : undefined) ??
    exact('axiom-windows-setup.msi') ??
    msiAssets.find(({ name }) => archPattern.test(name)) ??
    msiAssets[0] ??
    assets.find(({ name }) => /windows-setup.*\.exe$/i.test(name))
  )
}

export function selectPlatformInstaller(
  assets: GitHubReleaseAsset[]
): GitHubReleaseAsset | undefined {
  const arch = INSTALLER_ARCH_LABELS[process.arch] ?? process.arch
  const archPattern = new RegExp(`(?:^|[-_.])${arch}(?:[-_.]|$)`, 'i')
  if (process.platform === 'win32') {
    return selectWindowsInstaller(assets, archPattern)
  }
  if (process.platform === 'darwin') {
    const dmgAssets = assets.filter(({ name }) => /\.dmg$/i.test(name))
    return (
      dmgAssets.find(({ name }) => name.toLowerCase() === `axiom-macos-${process.arch}.dmg`) ??
      dmgAssets.find(({ name }) => archPattern.test(name)) ??
      dmgAssets.find(({ name }) => name.toLowerCase() === 'axiom-macos-universal.dmg') ??
      dmgAssets[0] ??
      assets.find(({ name }) => /\.zip$/i.test(name) && archPattern.test(name))
    )
  }
  if (process.platform === 'linux') {
    const name = findInstallerAssetName(
      process.platform,
      assets.map((asset) => asset.name),
      process.arch
    )
    return (
      assets.find(({ name }) => /\.AppImage$/i.test(name) && archPattern.test(name)) ??
      assets.find((asset) => asset.name === name)
    )
  }
  return undefined
}

export async function downloadGitHubInstaller(
  assetUrl: string,
  file: string,
  progress: (percent: number) => void
): Promise<void> {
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
}

export function getGitHubReleasePage(release: GitHubRelease, version: string): string {
  const url = release.html_url
  if (url && isTrustedGitHubUrl(url)) {
    const { pathname, origin } = new URL(url)
    if (`${origin}${pathname}`.toLowerCase().startsWith(`${CHANGELOG_URL.toLowerCase()}/tag/`)) {
      return url
    }
  }
  return getReleaseNotesUrlForVersion(version)
}

async function fetchGitHubReleases<T>(
  path: string,
  signal = AbortSignal.timeout(12_000)
): Promise<T | null> {
  const response = await net.fetch(`${RELEASES_API_BASE}${path}`, {
    redirect: 'error',
    signal,
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': `Axiom/${app.getVersion()}` }
  })
  if (response.ok) {
    return (await response.json()) as T
  }
  await cancelUnreadResponseBody(response)
  if (response.status === 404) {
    return null
  }
  throw new Error(`GitHub Releases returned HTTP ${response.status}.`)
}

async function listGitHubReleases(limit: number, signal?: AbortSignal): Promise<GitHubRelease[]> {
  const releases = await fetchGitHubReleases<GitHubRelease[]>(`/releases?per_page=${limit}`, signal)
  return (releases ?? []).filter((release) => !release.draft)
}

export async function listGitHubReleaseBuilds(channel: ReleaseChannel): Promise<ReleaseBuild[]> {
  const releases = await listGitHubReleases(15)
  const builds: ReleaseBuild[] = []
  for (const release of releases) {
    const version = normalizeTagToVersion(release.tag_name)
    if (getVersionChannel(version) !== channel) {
      continue
    }
    const assets = release.assets.filter((asset) => isTrustedGitHubUrl(asset.browser_download_url))
    const installer = selectPlatformInstaller(assets)
    const title = release.name?.trim()
    builds.push({
      tag: release.tag_name,
      version,
      channel,
      name: title && title !== release.tag_name ? title : null,
      publishedAt: release.published_at ?? null,
      releaseUrl: getGitHubReleasePage(release, version),
      installerUrl: installer?.browser_download_url ?? null
    })
  }
  return sortReleaseBuildsNewestFirst(builds)
}

export async function fetchLatestGitHubRelease(
  includePrerelease: boolean
): Promise<GitHubRelease | undefined> {
  const signal = AbortSignal.timeout(12_000)
  if (!includePrerelease) {
    const latest = await fetchGitHubReleases<GitHubRelease>('/releases/latest', signal)
    if (latest && !latest.draft) {
      return latest
    }
  }
  const releases = await listGitHubReleases(10, signal)
  return includePrerelease
    ? releases[0]
    : (releases.find((release) => !release.prerelease) ?? releases[0])
}

export async function fetchReleaseFeedTags(
  signal?: AbortSignal
): Promise<DatedReleaseTag[] | null> {
  if (signal?.aborted) {
    return null
  }
  const existing = inFlightFeedFetch
  if (existing) {
    return raceWithAbort(existing, signal)
  }
  const load = loadReleaseFeedTags()
  inFlightFeedFetch = load
  void load.finally(() => {
    if (inFlightFeedFetch === load) {
      inFlightFeedFetch = null
    }
  })
  return raceWithAbort(load, signal)
}

async function loadReleaseFeedTags(): Promise<DatedReleaseTag[] | null> {
  const deadline = AbortSignal.timeout(FEED_TOTAL_TIMEOUT_MS)
  for (let attempt = 1; ; attempt++) {
    try {
      return await fetchReleaseFeedOnce(deadline)
    } catch {
      // Stalls, resets, TLS errors and 5xx retry below while the shared deadline allows.
    }
    if (attempt === FEED_MAX_ATTEMPTS || deadline.aborted) {
      return null
    }
    const backoff = new Promise<void>((resolve) => setTimeout(resolve, 500 * attempt))
    await raceWithAbort(backoff, deadline)
  }
}

async function fetchReleaseFeedOnce(deadline: AbortSignal): Promise<DatedReleaseTag[] | null> {
  const stalled = new AbortController()
  let stallTimer: ReturnType<typeof setTimeout> | undefined
  const armStallTimer = (): void => {
    clearTimeout(stallTimer)
    stallTimer = setTimeout(() => stalled.abort(), FETCH_TIMEOUT_MS)
  }
  try {
    // Headers wait on the total deadline only; the stall timer starts with the body.
    const res = await net.fetch(ATOM_FEED_URL, {
      redirect: 'error',
      signal: AbortSignal.any([stalled.signal, deadline])
    })
    if (!res.ok || !res.body) {
      res.body?.cancel().catch(() => {})
      // GitHub 5xx is transient and retries below; a 4xx will not change on retry.
      if (res.status >= 500) {
        throw new Error(`Release feed HTTP ${res.status}`)
      }
      return null
    }
    const reader = res.body.getReader()
    const chunks: Uint8Array[] = []
    for (;;) {
      armStallTimer()
      const { done, value } = await reader.read()
      if (done) {
        break
      }
      chunks.push(value)
    }
    return parseReleaseFeed(Buffer.concat(chunks).toString('utf8'))
  } finally {
    clearTimeout(stallTimer)
  }
}

function parseReleaseFeed(body: string): DatedReleaseTag[] {
  const tags: DatedReleaseTag[] = []
  for (const entry of body.matchAll(ENTRY_RE)) {
    const tag = entry[1].match(TAG_HREF_RE)?.[1]
    if (!tag) {
      continue
    }
    const version = normalizeTagToVersion(tag)
    if (isValidVersion(version)) {
      const releasedAt = Date.parse(entry[1].match(ENTRY_UPDATED_RE)?.[1] ?? '')
      tags.push({ tag, version, releasedAt: Number.isNaN(releasedAt) ? null : releasedAt })
    }
  }
  tags.sort((left, right) => compareVersions(right.version, left.version))
  return tags
}
