import { AlertTriangle, CheckCircle2, Loader2, RefreshCw } from 'lucide-react'
import { AgentIcon } from '@/components/agent/icons/AgentIcon'
import { ManagedRuntimeInstallRow } from '@/components/managed-runtime/ManagedRuntimeInstallRow'
import {
  SettingsBadge,
  SettingsSegmentedControl
} from '@/components/settings/form-controls/SettingsFormControls'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { getAgentLabel } from '@/lib/agent-catalog/agent-catalog'
import { cn } from '@/lib/class-names'
import { useManagedRuntimeInstall } from '@/runtime/hosts/installation/use-managed-runtime-install'
import type { TuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent'
import { KVAX_SETUP_AGENTS } from './kvax-agent-install-catalog'
import { SetupEnvironmentSection } from './SetupEnvironmentSection'
import {
  SetupInstallButton,
  SetupInstallCommandBar,
  SetupInstallTerminalBox
} from './SetupInstallTerminalBox'
import { useSetupInstaller } from './use-setup-installer'

type AgentSurface = 'chat' | 'terminal'

type KvaxAgentSetupStepProps = {
  detectedSet: ReadonlySet<TuiAgent>
  isDetecting: boolean
  selectedAgent: TuiAgent | null
  onSelectAgent: (agent: TuiAgent) => void
  agentSurface: AgentSurface
  onAgentSurfaceChange: (surface: AgentSurface) => void
  onRedetect: () => void
}

function ManagedInstall({
  agent,
  label
}: {
  agent: TuiAgent
  label: string
}): React.JSX.Element | null {
  const observation = useManagedRuntimeInstall({ kind: 'local' }, agent, true)
  if (observation.kind !== 'active') {
    return null
  }
  return (
    <ManagedRuntimeInstallRow
      observation={observation}
      agentLabel={label}
      menu={false}
      buttonSize="xs"
    >
      {(line, actions) => (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">{line}</div>
          {actions}
        </div>
      )}
    </ManagedRuntimeInstallRow>
  )
}

export function KvaxAgentSetupStep({
  detectedSet,
  isDetecting,
  selectedAgent,
  onSelectAgent,
  agentSurface,
  onAgentSurfaceChange,
  onRedetect
}: KvaxAgentSetupStepProps): React.JSX.Element {
  const t = useTranslate()
  const installer = useSetupInstaller({ onInstallSucceeded: onRedetect })
  const { envReport, detectingEnvs, refreshEnvironments } = installer
  const nodeMissing = envReport?.environments.some(
    ({ id, installed }) => id === 'node' && !installed
  )
  const redetecting = isDetecting || detectingEnvs
  const detectedCount = KVAX_SETUP_AGENTS.filter(({ id }) => detectedSet.has(id)).length
  const noAgents = !isDetecting && detectedCount === 0
  const modeLabel = t('kvaxSetup.agents.workspaceMode', 'Default workspace mode')

  return (
    <div className="space-y-4">
      <div
        className={cn(
          'flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-3',
          noAgents ? 'border-status-warning-border bg-muted/40' : 'border-border bg-muted/30'
        )}
      >
        <p role="status" className="flex min-w-0 items-start gap-2 text-sm text-foreground">
          {isDetecting ? (
            <>
              <Loader2
                className="size-4 shrink-0 animate-spin text-muted-foreground motion-reduce:animate-none"
                aria-hidden="true"
              />
              {t('kvaxSetup.agents.detecting', 'Detecting installed CLI agents…')}
            </>
          ) : noAgents ? (
            <>
              <AlertTriangle className="size-4 shrink-0 text-status-warning" aria-hidden="true" />
              {t(
                'kvaxSetup.installer.noAgents',
                'No CLI agents detected yet. Install an agent below to get started.'
              )}
            </>
          ) : (
            <>
              <CheckCircle2 className="size-4 shrink-0 text-status-success" aria-hidden="true" />
              {t('kvaxSetup.agents.detected', 'Detected {{count}} installed CLI agents.', {
                count: detectedCount
              })}
            </>
          )}
        </p>
        <Button
          type="button"
          variant="outline"
          size="xs"
          disabled={redetecting}
          onClick={() => {
            void refreshEnvironments()
            onRedetect()
          }}
        >
          <RefreshCw
            className={cn('size-3.5', redetecting && 'animate-spin motion-reduce:animate-none')}
            aria-hidden="true"
          />
          {t('kvaxSetup.agents.redetect', 'Re-detect')}
        </Button>
      </div>

      <SetupEnvironmentSection installer={installer} />

      <ul className="space-y-2.5">
        {KVAX_SETUP_AGENTS.map((entry) => {
          const label = getAgentLabel(entry.id)
          const installed = detectedSet.has(entry.id)
          const selected = selectedAgent === entry.id
          const targetId = entry.installTargetId
          const plan = envReport?.agentInstallCommands[entry.id]
          const installCommand = plan?.installCommand ?? entry.installCommand
          const run = installer.runs[targetId]
          const running = run?.status === 'running'
          const needsNode = Boolean(plan?.requiresNode && nodeMissing)
          return (
            <li
              key={entry.id}
              className={cn(
                'space-y-2 rounded-lg border p-3.5 transition-colors',
                selected ? 'border-primary bg-accent/20' : 'border-border bg-card'
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  {selected && installed ? (
                    <CheckCircle2 className="size-3.5 text-muted-foreground" aria-hidden="true" />
                  ) : null}
                  <AgentIcon agent={entry.id} size={18} />
                  <span className="text-sm font-medium text-foreground">{label}</span>
                  <span className="font-mono text-xs text-muted-foreground">{entry.cmd}</span>
                  <SettingsBadge tone="muted">{entry.protocolLabel}</SettingsBadge>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {installed ? (
                    <>
                      <SettingsBadge>{t('kvaxSetup.agents.installed', 'Installed')}</SettingsBadge>
                      {selected ? (
                        <SettingsBadge>{t('kvaxSetup.agents.default', 'Default')}</SettingsBadge>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost-muted"
                          size="xs-compact"
                          aria-label={t(
                            'kvaxSetup.agents.setAgentDefault',
                            'Set default for {{agent}}',
                            { agent: label }
                          )}
                          onClick={() => onSelectAgent(entry.id)}
                        >
                          {t('kvaxSetup.agents.setDefault', 'Set default')}
                        </Button>
                      )}
                    </>
                  ) : (
                    <>
                      <SettingsBadge tone="muted">
                        {isDetecting
                          ? t('kvaxSetup.agents.checking', 'Checking…')
                          : t('kvaxSetup.agents.notInstalled', 'Not installed')}
                      </SettingsBadge>
                      <SetupInstallButton
                        running={running}
                        disabled={redetecting || needsNode || plan?.canAutoInstall === false}
                        onClick={() => void installer.startInstall(targetId, installCommand)}
                      />
                    </>
                  )}
                </div>
              </div>
              {installed ? null : (
                <>
                  {entry.managedInstall ? <ManagedInstall agent={entry.id} label={label} /> : null}
                  <SetupInstallCommandBar
                    docsUrl={entry.docsUrl}
                    installCommand={installCommand}
                    terminalDisabled={
                      running || detectingEnvs || needsNode || plan?.installCommand === null
                    }
                    onOpenTerminal={() => void installer.openInSystemTerminal(targetId)}
                  />
                  {needsNode ? (
                    <p className="text-xs text-muted-foreground">
                      {t('kvaxSetup.installer.requiresNode', 'Install Node.js / npm first.')}
                    </p>
                  ) : null}
                </>
              )}
              {run ? (
                <SetupInstallTerminalBox
                  run={run}
                  onStop={() => void installer.cancelInstall(targetId)}
                  onClose={() => installer.dismissTerminal(targetId)}
                />
              ) : null}
            </li>
          )
        })}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 px-4 py-3">
        <div className="space-y-0.5">
          <p className="text-sm font-medium text-foreground">{modeLabel}</p>
          <p className="text-xs text-muted-foreground">
            {t(
              'kvaxSetup.agents.workspaceModeDetail',
              'Choose Chat UI or Terminal when starting agents.'
            )}
          </p>
        </div>
        <SettingsSegmentedControl<AgentSurface>
          ariaLabel={modeLabel}
          size="sm"
          value={agentSurface}
          onChange={onAgentSurfaceChange}
          options={[
            { value: 'chat', label: t('kvaxSetup.agents.chat', 'Chat UI') },
            { value: 'terminal', label: t('kvaxSetup.agents.terminal', 'Terminal') }
          ]}
        />
      </div>
    </div>
  )
}
