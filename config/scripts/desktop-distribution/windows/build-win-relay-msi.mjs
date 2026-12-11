import { spawnSync } from 'node:child_process'
import windowsPackageArchitecture from '../../../windows-package-architecture.cjs'

const env = {
  ...process.env,
  ORCA_SKIP_MOBILE_WEB_BUNDLE: '1',
  ORCA_RELAY_MSI_BUILD: '1',
  ORCA_BACKGROUND_LAUNCH: '1'
}
const arch = windowsPackageArchitecture.isWindowsArm64Build(env) ? '--arm64' : '--x64'
const steps = [
  ['run', 'build:desktop:relay'],
  ['run', 'build:native'],
  ['run', 'ensure:electron-runtime'],
  [
    'exec',
    'electron-builder',
    '--config',
    'config/electron-builder.config.cjs',
    '--win',
    'msi',
    '--publish',
    'never',
    arch
  ]
]

for (const args of steps) {
  const { error, signal, status } = spawnSync('pnpm', args, {
    env,
    stdio: 'inherit',
    shell: process.platform === 'win32'
  })
  if (error) {
    console.error(error.message)
  } else if (signal) {
    console.error(`pnpm ${args.join(' ')} stopped on ${signal}`)
  }
  if (status !== 0) {
    process.exit(status ?? 1)
  }
}
