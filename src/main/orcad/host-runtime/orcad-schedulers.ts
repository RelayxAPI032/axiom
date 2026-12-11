import type { AutomationService } from '../../automations/automation-service'
import { createRuntimeAutomationService } from '../../automations/runtime-automation-service'
import type { Store } from '../../persistence/loading-store/store'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import { startWorkspaceCleanupRunner } from '../../workspaces/cleanup/workspace-cleanup-runner-startup'
import { getWorkspaceCleanupRunner } from '../../workspaces/cleanup/workspace-cleanup-runner-registry'
import type { OrcadUsageClients } from './orcad-usage-service'

/** Start workspace cleanup and keep the automation service available to runtime handlers. */
export function startOrcadSchedulers(
  runtime: OrcaRuntimeService,
  store: Store,
  usage: OrcadUsageClients,
  registerCleanup: (cleanup: () => void) => void
): { automations: AutomationService } {
  const automations = createRuntimeAutomationService({
    store,
    runtime,
    ...usage,
    allowRemoteHostScheduling: false
  })
  registerCleanup(() => automations.stop())
  const cleanupRunner = startWorkspaceCleanupRunner(runtime, store)
  registerCleanup(() => cleanupRunner?.stop())
  return { automations }
}

/** A cleanup run mid-removal must finish before idle exit. */
export function orcadSchedulersKeepHostBusy(runtime: OrcaRuntimeService): boolean {
  return getWorkspaceCleanupRunner(runtime)?.isRunning() === true
}
