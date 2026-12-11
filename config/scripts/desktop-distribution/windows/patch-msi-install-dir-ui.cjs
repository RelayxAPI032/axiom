const { readFileSync, writeFileSync } = require('node:fs')

const installDirUi = '<UIRef Id="WixUI_InstallDir"/>'
const directoryBinding = '<Property Id="WIXUI_INSTALLDIR" Value="APPLICATIONFOLDER"/>'
const secureInstallFolder = '<Property Id="APPLICATIONFOLDER" Secure="yes"/>'
const perUser = 'WixAppFolder = "WixPerUserFolder"'
const perMachine = 'WixAppFolder = "WixPerMachineFolder"'

function publishScopeNext(action, order, condition) {
  return `<Publish Dialog="InstallScopeDlg" Control="Next" ${action} Order="${order}">${condition}</Publish>`
}

const originalPerUser = publishScopeNext('Event="NewDialog" Value="VerifyReadyDlg"', 6, perUser)
const originalPerMachine = publishScopeNext(
  'Event="NewDialog" Value="InstallDirDlg"',
  7,
  perMachine
)
const originalDirNext =
  '<Publish Dialog="InstallDirDlg" Control="Next" Event="NewDialog" Value="VerifyReadyDlg" Order="2">1</Publish>'
const originalReadyBack =
  '<Publish Dialog="VerifyReadyDlg" Control="Back" Event="NewDialog" Value="InstallScopeDlg" Order="2">NOT Installed</Publish>'

function patchMsiInstallDirUi(projectFilePath) {
  const xml = readFileSync(projectFilePath, 'utf8')
  const newline = xml.includes('\r\n') ? '\r\n' : '\n'
  const lines = xml.split(newline)
  const programFilesFolder = xml.match(/<Directory Id="(ProgramFiles(?:64)?Folder)">/)?.[1]
  if (!programFilesFolder) {
    throw new Error(
      `Cannot enable the MSI folder picker in ${projectFilePath}. Missing Program Files directory.`
    )
  }

  const defaultPerUser = publishScopeNext(
    'Property="APPLICATIONFOLDER" Value="[LocalAppDataFolder]Programs\\KVAX Agent"',
    6,
    perUser
  )
  const defaultPerMachine = publishScopeNext(
    `Property="APPLICATIONFOLDER" Value="[${programFilesFolder}]KVAX Agent"`,
    7,
    perMachine
  )
  const openFolderPicker = publishScopeNext('Event="NewDialog" Value="InstallDirDlg"', 8, '1')
  const sharedEntries = [installDirUi, directoryBinding]
  const originalEvents = [originalPerUser, originalPerMachine, originalDirNext, originalReadyBack]
  const addedEntries = [secureInstallFolder, defaultPerUser, defaultPerMachine, openFolderPicker]
  const authored = lines.map((line) => line.trim())
  const occursOnce = (entry) => authored.filter((line) => line === entry).length === 1
  if (
    [...sharedEntries, ...addedEntries].every(occursOnce) &&
    originalEvents.every((entry) => !authored.includes(entry))
  ) {
    return
  }

  const unexpected = [...sharedEntries, ...originalEvents].find((entry) => !occursOnce(entry))
  if (unexpected || addedEntries.some((entry) => authored.includes(entry))) {
    throw new Error(
      `Cannot enable the MSI folder picker in ${projectFilePath}` +
        '. The electron-builder WiX template changed or is partially patched.' +
        (unexpected ? ` Expected one entry matching ${unexpected}` : '')
    )
  }

  const replacements = new Map([
    [directoryBinding, [directoryBinding, secureInstallFolder]],
    [originalPerUser, [defaultPerUser]],
    [originalPerMachine, [defaultPerMachine, openFolderPicker]],
    // WixUI_InstallDir already validates Next and returns Back to the folder picker.
    [originalDirNext, []],
    [originalReadyBack, []]
  ])
  const patchedLines = lines.flatMap((line, index) => {
    const replacement = replacements.get(authored[index])
    if (!replacement) {
      return line
    }
    const indent = line.slice(0, line.length - line.trimStart().length)
    return replacement.map((entry) => indent + entry)
  })
  writeFileSync(projectFilePath, patchedLines.join(newline), 'utf8')
}

module.exports = { patchMsiInstallDirUi }
