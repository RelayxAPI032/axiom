import type { GlobalSettings } from '../../../../../../shared/settings/global-settings-types'

type BrowserSshWorkspaceRoutingSettingProps = {
  settings: Pick<
    GlobalSettings,
    'browserSshWorkspaceRoutingEnabled' | 'browserSshWorkspaceRoutingDisabledTargetIds'
  >
  updateSettings: (updates: Partial<GlobalSettings>) => void
}

export function BrowserSshWorkspaceRoutingSetting(
  _props: BrowserSshWorkspaceRoutingSettingProps
): React.JSX.Element | null {
  return null
}
