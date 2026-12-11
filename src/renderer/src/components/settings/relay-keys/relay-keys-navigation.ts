import { useAppStore } from '@/store/index'

export function openRelayKeysSettings(): void {
  const { openSettingsPage, openSettingsTarget } = useAppStore.getState()
  openSettingsPage()
  openSettingsTarget({ pane: 'relay-keys', repoId: null })
}
