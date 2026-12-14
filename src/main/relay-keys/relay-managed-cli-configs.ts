import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { buildRelayEnvForAgent, type RelaySlotConfigOverrides } from '../../shared/relay-keys'
import { inCredentialFileOrder, stageCredentialFile } from '../credentials/credential-file-io'

export const CODEX_RELAY_PROVIDER_ID = 'relayx_api'

function managedDir(name: string): string {
  return join(homedir(), '.axiom-agent', 'relay-managed', name)
}

async function readManagedFile(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8')
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return null
    }
    throw error
  }
}

export async function ensureManagedAntigravityRelayConfig(
  apiKey: string | null,
  overrides?: RelaySlotConfigOverrides
): Promise<{ geminiDir: string; env: Record<string, string> }> {
  const geminiDir = managedDir('antigravity-dir')
  const path = join(geminiDir, 'settings.json')
  await inCredentialFileOrder(path, async () => {
    const raw = await readManagedFile(path)
    let settings: object = {}
    if (raw !== null) {
      try {
        const parsed: unknown = JSON.parse(raw)
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('Expected settings object')
        }
        if ('modelProvider' in parsed && parsed.modelProvider === 'gemini') {
          return
        }
        settings = parsed
      } catch {
        throw new Error('Managed Antigravity settings could not be decoded')
      }
    }
    await stageCredentialFile(
      path,
      `${JSON.stringify({ ...settings, modelProvider: 'gemini' }, null, 2)}\n`,
      { createDirectory: true, durable: true }
    )
  })
  return { geminiDir, env: buildRelayEnvForAgent('antigravity', apiKey, overrides) }
}
