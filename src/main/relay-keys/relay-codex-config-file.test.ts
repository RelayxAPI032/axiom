import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { readRelayCodexConfigFile, writeRelayCodexConfigFile } from './relay-codex-config-file'

it('preserves a concurrent user edit and the previous backup until a current snapshot is published', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'codex-config-publication-'))
  try {
    const path = join(directory, 'config.toml')
    await writeFile(path, 'model = "original"\n')
    await writeFile(`${path}.bak`, 'model = "backup"\n')
    const stale = await readRelayCodexConfigFile(path)
    let checks = 0
    expect(
      await writeRelayCodexConfigFile(stale, 'model = "relay"\n', async () => {
        checks += 1
        if (checks === 2) {
          await writeFile(path, 'model = "manual"\n')
        }
        return true
      })
    ).toBe(false)
    expect(await readFile(path, 'utf8')).toBe('model = "manual"\n')
    expect(await readFile(`${path}.bak`, 'utf8')).toBe('model = "backup"\n')

    const current = await readRelayCodexConfigFile(path)
    expect(await writeRelayCodexConfigFile(current, 'model = "relay"\n', () => true)).toBe(true)
    expect(await readFile(path, 'utf8')).toBe('model = "relay"\n')
    expect(await readFile(`${path}.bak`, 'utf8')).toBe('model = "manual"\n')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
