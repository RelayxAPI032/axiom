import type {
  ImportLocalKeyInput,
  LocalApiInspectionReport,
  RelayChannelId,
  RelayConnectionTestInput,
  RelayConnectionTestResult,
  RelayKeysPublicState,
  RelayModelListInput,
  UpsertRelayKeySlotInput
} from '../../../shared/relay-keys'

export type RelayKeysApi = {
  getState: () => Promise<RelayKeysPublicState>
  upsertSlot: (input: UpsertRelayKeySlotInput) => Promise<RelayKeysPublicState>
  deleteSlot: (slotId: string) => Promise<RelayKeysPublicState>
  setActiveSlot: (channel: RelayChannelId, slotId: string | null) => Promise<RelayKeysPublicState>
  testConnection: (input: RelayConnectionTestInput) => Promise<RelayConnectionTestResult>
  listModels: (input: RelayModelListInput) => Promise<string[]>
  inspectLocalConfigs: () => Promise<LocalApiInspectionReport>
  importLocalKey: (input: ImportLocalKeyInput) => Promise<RelayKeysPublicState>
  onChanged: (callback: (state: RelayKeysPublicState) => void) => () => void
}
