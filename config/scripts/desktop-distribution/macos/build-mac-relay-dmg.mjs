import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { resolvePnpmCliInvocation } from '../../tool-invocation/pnpm-cli-invocation.mjs'

if (process.platform !== 'darwin') {
  throw new Error('Axiom DMG packaging requires macOS')
}

const args = process.argv.slice(2)
const arch = args.length === 0 ? process.arch : /^--arch=(arm64|x64)$/.exec(args[0])?.[1]
if (args.length > 1 || (arch !== 'arm64' && arch !== 'x64')) {
  throw new Error('Usage: build-mac-relay-dmg.mjs [--arch=arm64|--arch=x64]')
}

const cwd = resolve(import.meta.dirname, '../../../..')
const env = {
  ...process.env,
  ORCA_SKIP_MOBILE_WEB_BUNDLE: '1',
  ORCA_RELAY_MSI_BUILD: '1',
  ORCA_BACKGROUND_LAUNCH: '1',
  AXIOM_MAC_ARCH: arch
}
const iconDir = join(cwd, 'resources', 'build')
const tempDir = mkdtempSync(join(tmpdir(), 'axiom-icon-'))
try {
  const iconset = join(tempDir, 'Axiom.iconset')
  const icns = join(tempDir, 'Axiom.icns')
  const source = join(iconDir, 'icon.png')
  mkdirSync(iconset)
  for (const size of [16, 32, 128, 256, 512]) {
    for (const scale of [1, 2]) {
      const pixels = String(size * scale)
      const suffix = scale === 2 ? '@2x' : ''
      const output = join(iconset, `icon_${size}x${size}${suffix}.png`)
      execFileSync('/usr/bin/sips', ['-z', pixels, pixels, source, '--out', output], { env })
    }
  }
  execFileSync('/usr/bin/iconutil', ['-c', 'icns', '-o', icns, iconset], { env })
  copyFileSync(icns, join(iconDir, 'icon.icns'))
} finally {
  rmSync(tempDir, { recursive: true, force: true })
}

const { command, prefixArgs, shell } = resolvePnpmCliInvocation()
const steps = [
  ['run', 'build:desktop:relay'],
  ['run', 'build:native'],
  ['run', 'ensure:electron-runtime'],
  [
    'exec',
    'electron-builder',
    '--config',
    'config/electron-builder.config.cjs',
    '--mac',
    'dmg',
    '--publish',
    'never',
    `--${arch}`
  ]
]
for (const step of steps) {
  execFileSync(command, [...prefixArgs, ...step], { cwd, env, shell, stdio: 'inherit' })
}

const artifact = join(cwd, 'dist', `axiom-macos-${arch}.dmg`)
const sizeMb = (statSync(artifact).size / 1_000_000).toFixed(2)
console.log(`[build-mac-relay-dmg] ${artifact} (${sizeMb} MB)`)
