import type { useAddRepoHostSelection } from './use-add-repo-host-selection'

export function AddRepoHostSelectorSlot(_props: {
  hostSelection: ReturnType<typeof useAddRepoHostSelection>
  onManageHosts?: () => void
}): React.JSX.Element | null {
  return null
}
