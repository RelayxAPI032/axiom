import { ipcRenderer } from 'electron'
import type { RelayKeysPublicState } from '../../../shared/relay-keys'
import type { RelayKeysApi } from './relay-keys-api'

export const relayKeysApi: RelayKeysApi = {
  getState: () => ipcRenderer.invoke('relayKeys:getState'),
  upsertSlot: (input) => ipcRenderer.invoke('relayKeys:upsertSlot', input),
  deleteSlot: (slotId) => ipcRenderer.invoke('relayKeys:deleteSlot', slotId),
  setActiveSlot: (channel, slotId) =>
    ipcRenderer.invoke('relayKeys:setActiveSlot', channel, slotId),
  setChannelMode: (channel, mode) => ipcRenderer.invoke('relayKeys:setChannelMode', channel, mode),
  testConnection: (input) => ipcRenderer.invoke('relayKeys:testConnection', input),
  inspectLocalConfigs: () => ipcRenderer.invoke('relayKeys:inspectLocalConfigs'),
  importLocalKey: (input) => ipcRenderer.invoke('relayKeys:importLocalKey', input),
  onChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, state: RelayKeysPublicState) => {
      callback(state)
    }
    ipcRenderer.on('relayKeys:changed', listener)
    return () => {
      ipcRenderer.removeListener('relayKeys:changed', listener)
    }
  }
}
