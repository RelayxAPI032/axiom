const { lstatSync, readdirSync, rmSync } = require('node:fs')
const { join } = require('node:path')

const keptLocales = new Set(['en-US.pak', 'zh-CN.pak', 'zh-TW.pak'])

function readDirectory(directory) {
  return lstatSync(directory, { throwIfNoEntry: false })?.isDirectory()
    ? readdirSync(directory, { withFileTypes: true })
    : []
}

function byteSize(path) {
  const entry = lstatSync(path, { throwIfNoEntry: false })
  if (!entry) {
    return 0
  }
  if (!entry.isDirectory()) {
    return entry.size
  }
  return readdirSync(path).reduce((total, name) => total + byteSize(join(path, name)), 0)
}

function pruneRelayMsiBundle({ appOutDir, resourcesDir, arch, platform = 'win32' }) {
  if (process.env.ORCA_RELAY_MSI_BUILD !== '1' || !['win32', 'darwin'].includes(platform)) {
    return
  }

  const targetArch = arch === 3 ? 'arm64' : 'x64'
  const foreignArch = targetArch === 'x64' ? 'arm64' : 'x64'
  let bytesSaved = 0
  const prune = (path) => {
    const bytes = byteSize(path)
    rmSync(path, { recursive: true, force: true })
    bytesSaved += bytes
  }

  if (platform === 'win32') {
    const localesDir = join(appOutDir, 'locales')
    for (const entry of readDirectory(localesDir)) {
      if (entry.isFile() && entry.name.endsWith('.pak') && !keptLocales.has(entry.name)) {
        prune(join(localesDir, entry.name))
      }
    }
  }

  const ripgrepDir = join(resourcesDir, 'ripgrep')
  for (const { name } of readDirectory(ripgrepDir)) {
    if (name !== `${platform}-${targetArch}` && name !== 'licenses') {
      prune(join(ripgrepDir, name))
    }
  }

  prune(join(resourcesDir, 'onboarding', 'feature-wall'))

  const nodeModulesDir = join(resourcesDir, 'node_modules')
  if (platform === 'win32') {
    const nodePtyDir = join(nodeModulesDir, 'node-pty')
    prune(join(nodePtyDir, 'prebuilds', `win32-${foreignArch}`))
    const conptyDir = join(nodePtyDir, 'third_party', 'conpty')
    for (const entry of readDirectory(conptyDir)) {
      if (entry.isDirectory()) {
        prune(join(conptyDir, entry.name, `win10-${foreignArch}`))
      }
    }
  }

  for (const name of ['@transcribe-cpp', 'transcribe-cpp', '@koromix', 'koffi']) {
    prune(join(nodeModulesDir, name))
  }

  const platformName = platform === 'darwin' ? 'macOS' : 'Windows'
  console.log(
    `[prune-relay-msi] Removed ${bytesSaved} bytes (${(bytesSaved / 1_000_000).toFixed(2)} MB) from the ${platformName} ${targetArch} bundle`
  )
}

module.exports = { pruneRelayMsiBundle }
