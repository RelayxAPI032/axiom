import type { SidebarHostOption } from '../../worktree-list/controls/sidebar-host-options'
import type { ExecutionHostId } from '../../../../../../shared/execution-host/execution-host'

export { getAddRepoHostStatusDetail } from './add-repo-host-status-detail'

type AddRepoHostSelectorProps = {
  hosts: SidebarHostOption[]
  selectedHostId: ExecutionHostId | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelectHost: (hostId: ExecutionHostId) => void
  onConnectHost?: (hostId: ExecutionHostId) => void
  onAddSshHost?: () => void
  onAddRemoteServer?: () => void
  /** Present only where WSL hosts are available and turned on. */
  onAddWslHost?: () => void
  /** Serve-only: why "Add WSL distro" is missing from the add-host menu. */
  wslHostsPausedNote?: string
  /** Opens Remote Orca servers → WSL distros as hosts, for a WSL host listed while that is off. */
  onOpenWslHostsSetting?: () => void
  onManageHosts?: () => void
}

export function AddRepoHostSelector(_props: AddRepoHostSelectorProps): React.JSX.Element | null {
  return null
}
