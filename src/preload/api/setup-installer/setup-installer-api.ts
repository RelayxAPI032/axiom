import type {
  SetupEnvironmentReport,
  SetupInstallEvent,
  SetupInstallTargetId,
  StartSetupInstallResult
} from '../../../shared/setup-installer'

export type SetupInstallerApi = {
  detectEnvironments: () => Promise<SetupEnvironmentReport>
  runInstall: (targetId: SetupInstallTargetId) => Promise<StartSetupInstallResult>
  cancelInstall: (targetId: SetupInstallTargetId) => Promise<void>
  openInSystemTerminal: (
    targetId: SetupInstallTargetId
  ) => Promise<{ ok: boolean; command: string }>
  onEvent: (callback: (event: SetupInstallEvent) => void) => () => void
}
