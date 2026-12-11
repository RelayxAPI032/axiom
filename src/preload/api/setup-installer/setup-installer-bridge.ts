import { ipcRenderer, type IpcRendererEvent } from 'electron'
import type { SetupInstallEvent } from '../../../shared/setup-installer'
import type { SetupInstallerApi } from './setup-installer-api'

export const setupInstallerApi: SetupInstallerApi = {
  detectEnvironments: () => ipcRenderer.invoke('setupInstaller:detectEnvironments'),
  runInstall: (targetId) => ipcRenderer.invoke('setupInstaller:runInstall', targetId),
  cancelInstall: (targetId) => ipcRenderer.invoke('setupInstaller:cancelInstall', targetId),
  openInSystemTerminal: (targetId) =>
    ipcRenderer.invoke('setupInstaller:openInSystemTerminal', targetId),
  onEvent: (callback) => {
    const listener = (_event: IpcRendererEvent, event: SetupInstallEvent) => callback(event)
    ipcRenderer.on('setupInstaller:event', listener)
    return () => {
      ipcRenderer.removeListener('setupInstaller:event', listener)
    }
  }
}
