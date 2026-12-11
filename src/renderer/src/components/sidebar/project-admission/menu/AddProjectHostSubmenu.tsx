import type { AddRemoteHostMode } from '../../host-admission/ssh/AddRemoteHostDialog'
import type { useAddRepoHostSelection } from '../host-selection/use-add-repo-host-selection'

export { ADD_PROJECT_MENU_ATTRIBUTE, isWithinAddProjectMenu } from './add-project-menu-dom'

type AddProjectHostSubmenuProps = {
  hostSelection: ReturnType<typeof useAddRepoHostSelection>
  subOpen: boolean
  onSubOpenChange: (open: boolean) => void
  onOpenRemoteHostDialog: (mode: AddRemoteHostMode) => void
  onHostPicked?: () => void
  preserveWorkspaceBoardOpen?: boolean
}

export function AddProjectHostSubmenu(
  _props: AddProjectHostSubmenuProps
): React.JSX.Element | null {
  return null
}
