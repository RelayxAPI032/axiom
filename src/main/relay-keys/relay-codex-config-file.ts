import { lstat, readFile, realpath } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { stageCredentialFile } from '../credentials/credential-file-io'

type ConfigSnapshot = {
  path: string
  target: string
  content: string | null
}

async function entryAt(path: string) {
  try {
    return await lstat(path)
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return null
    }
    throw error
  }
}

async function resolveTarget(path: string): Promise<string> {
  if (await entryAt(path)) {
    return realpath(path)
  }
  const parent = dirname(path)
  return parent === path ? path : join(await resolveTarget(parent), basename(path))
}

async function readContent(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8')
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return null
    }
    throw error
  }
}

export async function readRelayCodexConfigFile(path: string): Promise<ConfigSnapshot> {
  const target = await resolveTarget(path)
  return { path, target, content: await readContent(target) }
}

export async function writeRelayCodexConfigFile(
  snapshot: ConfigSnapshot,
  content: string,
  shouldPublish: () => boolean | Promise<boolean>
): Promise<boolean> {
  const current = async () => {
    if (!(await shouldPublish())) {
      return false
    }
    const target = await resolveTarget(snapshot.path)
    return target === snapshot.target && (await readContent(target)) === snapshot.content
  }
  if (!(await current())) {
    return false
  }
  if (snapshot.content !== null) {
    const backupPath = `${snapshot.target}.bak`
    let backedUp = false
    await stageCredentialFile(backupPath, snapshot.content, {
      createDirectory: true,
      durable: true,
      shouldPublish: async () => {
        const entry = await entryAt(backupPath)
        if (entry?.isSymbolicLink() || (entry && !entry.isFile())) {
          throw new Error('Refusing to replace a linked or non-file Codex configuration backup')
        }
        backedUp = await current()
        return backedUp
      }
    })
    if (!backedUp) {
      return false
    }
  }
  let published = false
  await stageCredentialFile(snapshot.target, content, {
    createDirectory: true,
    durable: true,
    shouldPublish: async () => {
      published = await current()
      return published
    }
  })
  return published
}
