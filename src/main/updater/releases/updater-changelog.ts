import type { ChangelogData } from '../../../shared/updater/update-status-types'

export const CHANGELOG_URL = 'https://github.com/RelayxAPI032/axiom/releases'

export function formatReleaseBody(body: string | null | undefined, version: string): string {
  const description = body
    ?.replace(/\r\n/g, '\n')
    .replace(/^[ \t]{0,3}(?:`{3,}|~{3,}).*$/gm, '')
    .replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\n(?:[ \t]*\n){2,}/g, '\n\n')
    .trim()
  if (!description) {
    return `Axiom v${version} is available on GitHub Releases.`
  }
  return description.length > 450 ? `${description.slice(0, 449).trimEnd()}…` : description
}

export async function fetchChangelog(
  _incomingVersion: string,
  _localVersion: string
): Promise<ChangelogData | null> {
  return null
}
