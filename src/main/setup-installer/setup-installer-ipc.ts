import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import { isTrustedUIRendererMainFrame } from '../ipc/ui'
import {
  cancelInstall,
  detectEnvironments,
  openInSystemTerminal,
  requireSetupInstallTarget,
  runInstall
} from './setup-installer-service'

function requireSetupRenderer(event: IpcMainInvokeEvent): void {
  if (!isTrustedUIRendererMainFrame(event)) {
    throw new Error('Setup installation is only available in the main desktop window.')
  }
}

export function registerSetupInstallerHandlers(): void {
  ipcMain.handle('setupInstaller:detectEnvironments', (event) => {
    requireSetupRenderer(event)
    return detectEnvironments()
  })
  ipcMain.handle('setupInstaller:runInstall', (event, target: unknown) => {
    requireSetupRenderer(event)
    return runInstall(requireSetupInstallTarget(target))
  })
  ipcMain.handle('setupInstaller:cancelInstall', (event, target: unknown) => {
    requireSetupRenderer(event)
    return cancelInstall(requireSetupInstallTarget(target))
  })
  ipcMain.handle('setupInstaller:openInSystemTerminal', (event, target: unknown) => {
    requireSetupRenderer(event)
    return openInSystemTerminal(requireSetupInstallTarget(target))
  })
}
