const { readFileSync, writeFileSync } = require('node:fs')

const originalPackage = '<Package Compressed="yes" InstallerVersion="500"/>'
const perMachinePackage =
  '<Package Compressed="yes" InstallerVersion="500" InstallScope="perMachine"/>'
const installDirUi = '<UIRef Id="WixUI_InstallDir"/>'
const directoryBinding = '<Property Id="WIXUI_INSTALLDIR" Value="APPLICATIONFOLDER"/>'
const secureInstallFolder = '<Property Id="APPLICATIONFOLDER" Secure="yes"/>'
const originalAppFolder = '<Property Id="WixAppFolder" Value="WixPerUserFolder"/>'
const perMachineAppFolder = '<Property Id="WixAppFolder" Value="WixPerMachineFolder"/>'
const duplicateAllUsersProperty = '<Property Id="ALLUSERS" Secure="yes" Value="1"/>'
const perUserInstallProperty = '<Property Id="MSIINSTALLPERUSER" Secure="yes" Value="1"/>'
const originalWelcomeNext =
  '<Publish Dialog="WelcomeDlg" Control="Next" Event="NewDialog" Value="InstallScopeDlg" Order="2">NOT Installed</Publish>'
const directWelcomeNext =
  '<Publish Dialog="WelcomeDlg" Control="Next" Event="NewDialog" Value="InstallDirDlg" Order="2">NOT Installed</Publish>'
const originalDirBack =
  '<Publish Dialog="InstallDirDlg" Control="Back" Event="NewDialog" Value="InstallScopeDlg" Order="2">1</Publish>'
const directDirBack =
  '<Publish Dialog="InstallDirDlg" Control="Back" Event="NewDialog" Value="WelcomeDlg" Order="2">1</Publish>'
const originalDirNext =
  '<Publish Dialog="InstallDirDlg" Control="Next" Event="NewDialog" Value="VerifyReadyDlg" Order="2">1</Publish>'
const originalReadyBack =
  '<Publish Dialog="VerifyReadyDlg" Control="Back" Event="NewDialog" Value="InstallScopeDlg" Order="2">NOT Installed</Publish>'

const scopePrefix = '<Publish Dialog="InstallScopeDlg" '

function patchMsiInstallDirUi(projectFilePath) {
  const xml = readFileSync(projectFilePath, 'utf8')
  const newline = xml.includes('\r\n') ? '\r\n' : '\n'
  const lines = xml.split(newline)
  const authored = lines.map((line) => line.trim())
  const occursOnce = (entry) => authored.filter((line) => line === entry).length === 1

  const sharedEntries = [installDirUi, directoryBinding]
  const addedEntries = [
    perMachinePackage,
    secureInstallFolder,
    perMachineAppFolder,
    directWelcomeNext,
    directDirBack
  ]
  const removedEntries = [
    originalPackage,
    originalAppFolder,
    duplicateAllUsersProperty,
    perUserInstallProperty,
    originalWelcomeNext,
    originalDirBack,
    originalDirNext,
    originalReadyBack
  ]

  if (
    [...sharedEntries, ...addedEntries].every(occursOnce) &&
    removedEntries.every((entry) => !authored.includes(entry)) &&
    !authored.some((line) => line.startsWith(scopePrefix))
  ) {
    return
  }

  const unexpected = [...sharedEntries, ...removedEntries].find((entry) => !occursOnce(entry))
  if (unexpected || addedEntries.some((entry) => authored.includes(entry))) {
    throw new Error(
      `Cannot configure the per-machine MSI installer folder picker in ${projectFilePath}` +
        '. The electron-builder WiX template changed or is partially patched.' +
        (unexpected ? ` Expected one entry matching ${unexpected}` : '')
    )
  }

  const replacements = new Map([
    [originalPackage, [perMachinePackage]],
    [directoryBinding, [directoryBinding, secureInstallFolder]],
    [originalAppFolder, [perMachineAppFolder]],
    [duplicateAllUsersProperty, []],
    [perUserInstallProperty, []],
    [originalWelcomeNext, [directWelcomeNext]],
    [originalDirBack, [directDirBack]],
    // WixUI_InstallDir validates Next and returns Back from VerifyReadyDlg to InstallDirDlg.
    [originalDirNext, []],
    [originalReadyBack, []]
  ])

  const patchedLines = lines.flatMap((line, index) => {
    const trimmed = authored[index]
    if (trimmed.startsWith(scopePrefix)) {
      return []
    }
    const replacement = replacements.get(trimmed)
    if (!replacement) {
      return line
    }
    const indent = line.slice(0, line.length - line.trimStart().length)
    return replacement.map((entry) => indent + entry)
  })
  writeFileSync(projectFilePath, patchedLines.join(newline), 'utf8')
}

module.exports = { patchMsiInstallDirUi }
