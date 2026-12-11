import { useAppStore } from '@/store/index'

export function openRelayKeysSettings(): void {
  useAppStore.getState().openRelayApiPage()
}
