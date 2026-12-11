import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, ExternalLink, Loader2, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { AgentIcon } from '@/components/agent/icons/AgentIcon'
import { ManagedRuntimeInstallRow } from '@/components/managed-runtime/ManagedRuntimeInstallRow'
import {
  SettingsBadge,
  SettingsSegmentedControl
} from '@/components/settings/form-controls/SettingsFormControls'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { getAgentLabel } from '@/lib/agent-catalog/agent-catalog'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { cn } from '@/lib/class-names'
import { useManagedRuntimeInstall } from '@/runtime/hosts/installation/use-managed-runtime-install'
import type { TuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent'
import { KVAX_SETUP_AGENTS, type KvaxSetupAgentEntry } from './kvax-agent-install-catalog'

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

function InstallGuide({
  entry,
  label
}: {
  entry: KvaxSetupAgentEntry
  label: string
}): React.JSX.Element {
  const t = useTranslate()
  const [copied, setCopied] = useState(false)
  const { installCommand } = entry

  useEffect(() => {
    if (!copied) {
      return
    }
    const timeout = window.setTimeout(() => setCopied(false), 2000)
    return () => window.clearTimeout(timeout)
  }, [copied])

  async function copyCommand(command: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(command)
      setCopied(true)
      toast.success(t('kvaxSetup.agents.commandCopied', 'Install command copied'))
    } catch {
      toast.error(t('kvaxSetup.agents.copyFailed', 'Could not copy the install command.'))
    }
  }

  return (
    <div className="space-y-2">
      {entry.managedInstall ? <ManagedInstall agent={entry.id} label={label} /> : null}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/40 px-3 py-1.5">
        {installCommand ? (
          <code className="break-all font-mono text-xs text-foreground">{installCommand}</code>
        ) : (
          <p className="text-xs text-muted-foreground">
            {t(
              'kvaxSetup.agents.guideInstruction',
              'Follow the official guide to install {{agent}}.',
              {
                agent: label
              }
            )}
          </p>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {installCommand ? (
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={copied}
              onClick={() => void copyCommand(installCommand)}
            >
              {copied ? t('kvaxSetup.agents.copied', 'Copied') : t('kvaxSetup.agents.copy', 'Copy')}
            </Button>
          ) : null}
          <Button
            type="button"
            variant={installCommand ? 'ghost-muted' : 'outline'}
            size="xs"
            onClick={(event) => openAppHttpLink(entry.docsUrl, { event, destination: 'system' })}
          >
            <ExternalLink className="size-3" aria-hidden="true" />
            {installCommand
              ? t('kvaxSetup.agents.installGuide', 'Install guide')
              : t('kvaxSetup.agents.openInstallGuide', 'Open install guide')}
          </Button>
        </div>
      </div>
    </div>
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
                'kvaxSetup.agents.noneDetected',
                'No CLI agents detected yet. Install at least one agent below, then click Re-detect.'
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
          disabled={isDetecting}
          onClick={onRedetect}
        >
          <RefreshCw
            className={cn('size-3.5', isDetecting && 'animate-spin motion-reduce:animate-none')}
            aria-hidden="true"
          />
          {t('kvaxSetup.agents.redetect', 'Re-detect')}
        </Button>
      </div>

      <ul className="space-y-2.5">
        {KVAX_SETUP_AGENTS.map((entry) => {
          const label = getAgentLabel(entry.id)
          const installed = detectedSet.has(entry.id)
          const selected = selectedAgent === entry.id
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
                    <SettingsBadge tone="muted">
                      {isDetecting
                        ? t('kvaxSetup.agents.checking', 'Checking…')
                        : t('kvaxSetup.agents.notInstalled', 'Not installed')}
                    </SettingsBadge>
                  )}
                </div>
              </div>
              {installed ? null : <InstallGuide entry={entry} label={label} />}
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
