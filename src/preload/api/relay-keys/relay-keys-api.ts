import type {
  ImportLocalKeyInput,
  LocalApiInspectionReport,
  RelayChannelId,
  RelayChannelMode,
  RelayConnectionTestInput,
  RelayConnectionTestResult,
  RelayKeysPublicState,
  RelayProviderChannelId,
  UpsertRelayKeySlotInput
} from '../../../shared/relay-keys'

export type RelayKeysApi = {
  getState: () => Promise<RelayKeysPublicState>
  upsertSlot: (input: UpsertRelayKeySlotInput) => Promise<RelayKeysPublicState>
  deleteSlot: (slotId: string) => Promise<RelayKeysPublicState>
  setActiveSlot: (channel: RelayChannelId, slotId: string | null) => Promise<RelayKeysPublicState>
  setChannelMode: (
    channel: RelayProviderChannelId,
    mode: RelayChannelMode
  ) => Promise<RelayKeysPublicState>
  testConnection: (input: RelayConnectionTestInput) => Promise<RelayConnectionTestResult>
  inspectLocalConfigs: () => Promise<LocalApiInspectionReport>
  importLocalKey: (input: ImportLocalKeyInput) => Promise<RelayKeysPublicState>
  onChanged: (callback: (state: RelayKeysPublicState) => void) => () => void
}
