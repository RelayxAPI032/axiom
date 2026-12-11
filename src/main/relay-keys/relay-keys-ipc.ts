import { BrowserWindow, ipcMain } from 'electron'
import type {
  ImportLocalKeyInput,
  RelayChannelId,
  RelayChannelMode,
  RelayConnectionTestInput,
  RelayProviderChannelId,
  UpsertRelayKeySlotInput
} from '../../shared/relay-keys'
import { getRelayKeysService } from './relay-keys-service'

export function registerRelayKeysHandlers(): void {
  const service = getRelayKeysService()
  ipcMain.handle('relayKeys:getState', () => service.getPublicState())
  ipcMain.handle('relayKeys:upsertSlot', (_event, input: UpsertRelayKeySlotInput) =>
    service.upsertSlot(input)
  )
  ipcMain.handle('relayKeys:deleteSlot', (_event, slotId: string) => service.deleteSlot(slotId))
  ipcMain.handle(
    'relayKeys:setActiveSlot',
    (_event, channel: RelayChannelId, slotId: string | null) =>
      service.setActiveSlot(channel, slotId)
  )
  ipcMain.handle(
    'relayKeys:setChannelMode',
    (_event, channel: RelayProviderChannelId, mode: RelayChannelMode) =>
      service.setChannelMode(channel, mode)
  )
  ipcMain.handle('relayKeys:testConnection', (_event, input: RelayConnectionTestInput) =>
    service.testConnection(input)
  )
  ipcMain.handle('relayKeys:inspectLocalConfigs', () => service.inspectLocalConfigs())
  ipcMain.handle('relayKeys:importLocalKey', (_event, input: ImportLocalKeyInput) =>
    service.importLocalKey(input)
  )

  service.onChanged((state) => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (window.isDestroyed() || window.webContents.isDestroyed()) {
        continue
      }
      try {
        window.webContents.send('relayKeys:changed', state)
      } catch {
        // A renderer can exit between the check and send.
      }
    }
  })
}
