import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { cpSync, mkdtempSync, renameSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [archArg = '--arch=x64', ...extraArgs] = process.argv.slice(2)
if (extraArgs.length || (archArg !== '--arch=x64' && archArg !== '--arch=arm64')) {
  throw new Error('Usage: pnpm run build:win:relay:zip [--arch=x64|--arch=arm64]')
}
if (process.platform !== 'win32') {
  throw new Error('Run this Windows portable packaging script on Windows.')
}

const arch = archArg.slice('--arch='.length)
const distDir = join(import.meta.dirname, '..', '..', '..', '..', 'dist')
const unpackedDir = join(distDir, arch === 'x64' ? 'win-unpacked' : 'win-arm64-unpacked')
const executable = join(unpackedDir, 'Axiom.exe')
if (!statSync(executable, { throwIfNoEntry: false })?.isFile()) {
  const arm64Hint = arch === 'arm64' ? ' with ORCA_WINDOWS_ARM64_BUILD=1 set' : ''
  throw new Error(`Missing ${executable}. Run pnpm run build:win:relay:msi first${arm64Hint}.`)
}

const outZip = join(distDir, `axiom-windows-${arch}-portable.zip`)
const temporaryZip = join(distDir, `.axiom-portable-${randomUUID()}.zip`)
const stagingParent = mkdtempSync(join(tmpdir(), 'axiom-portable-'))
const stagingDir = join(stagingParent, 'Axiom')
const system32Dir = join(process.env.SystemRoot || 'C:\\Windows', 'System32')
const options = { shell: false, stdio: 'inherit', windowsHide: true }

try {
  cpSync(unpackedDir, stagingDir, { recursive: true, dereference: true })
  rmSync(outZip, { force: true })

  try {
    execFileSync(
      join(system32Dir, 'tar.exe'),
      ['-a', '-c', '-f', temporaryZip, '-C', stagingParent, 'Axiom'],
      options
    )
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error
    }

    // Compress-Archive skips hidden files, so clear the flag on the staged copies.
    const command = [
      "$ErrorActionPreference = 'Stop'",
      'Get-ChildItem -LiteralPath $env:AXIOM_ZIP_SOURCE -Recurse -Force -Attributes Hidden | ForEach-Object {',
      '  $_.Attributes = $_.Attributes -band (-bnot [IO.FileAttributes]::Hidden)',
      '}',
      'Compress-Archive -LiteralPath $env:AXIOM_ZIP_SOURCE -DestinationPath $env:AXIOM_ZIP_DESTINATION'
    ].join('\n')
    execFileSync(
      join(system32Dir, 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
      ['-NoProfile', '-NonInteractive', '-Command', command],
      {
        ...options,
        env: { ...process.env, AXIOM_ZIP_SOURCE: stagingDir, AXIOM_ZIP_DESTINATION: temporaryZip }
      }
    )
  }

  const sizeMb = (statSync(temporaryZip).size / 1_000_000).toFixed(1)
  renameSync(temporaryZip, outZip)
  console.log(`Created ${outZip} (${sizeMb} MB)`)
} finally {
  rmSync(stagingParent, { recursive: true, force: true })
  rmSync(temporaryZip, { force: true })
}
