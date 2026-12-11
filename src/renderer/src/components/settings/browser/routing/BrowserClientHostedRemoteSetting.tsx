import type { GlobalSettings } from '../../../../../../shared/settings/global-settings-types'

type BrowserClientHostedRemoteSettingProps = {
  settings: Pick<GlobalSettings, 'browserClientHostedRemoteEnabled'>
  updateSettings: (updates: Partial<GlobalSettings>) => void
}

export function BrowserClientHostedRemoteSetting(
  _props: BrowserClientHostedRemoteSettingProps
): React.JSX.Element | null {
  return null
}
