import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import type { AppState } from '@/store/types'

export function selectHasDefaultWorktreeHostChoice(_state: AppState): boolean {
  return false
}

export function DefaultWorktreeHostSetting(_props: {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
}): React.JSX.Element | null {
  return null
}
