import { useId } from 'react'
import { ExternalLink, Loader2, SquareTerminal } from 'lucide-react'
import { SettingsBadge } from '@/components/settings/form-controls/SettingsFormControls'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import type { SetupEnvironmentId } from '../../../../../shared/setup-installer'
import { SetupInstallButton, SetupInstallTerminalBox } from './SetupInstallTerminalBox'
import type { useSetupInstaller } from './use-setup-installer'

function formatEnvironmentVersion(version: string | null): string {
  const firstLine = version?.trim().split(/[\r\n]/, 1)[0] ?? ''
  return firstLine.replace(/^(?:git version|Homebrew)\s+/i, '').trim()
}

export function SetupEnvironmentSection({
  installer
}: {
  installer: ReturnType<typeof useSetupInstaller>
}): React.JSX.Element {
  const t = useTranslate()
  const headingId = useId()
  const { envReport, detectingEnvs, envDetectionFailed } = installer
  const missingRequired = envReport?.environments.some(
    ({ id, installed }) => id !== 'brew' && !installed
  )
  const terminalLabel = t('kvaxSetup.installer.systemTerminal', 'System terminal')
  const labels = {
    node: t('kvaxSetup.env.node', 'Node.js / npm'),
    git: t('kvaxSetup.env.git', 'Git'),
    brew: t('kvaxSetup.env.brew', 'Homebrew')
  } satisfies Record<SetupEnvironmentId, string>

  return (
    <section
      aria-labelledby={headingId}
      className="space-y-2 rounded-lg border border-border bg-card p-3.5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 id={headingId} className="text-sm font-medium text-foreground">
          {t('kvaxSetup.env.title', 'Runtime environment')}
        </h3>
        {missingRequired ? (
          <SettingsBadge className="border-status-warning-border text-status-warning">
            {t('kvaxSetup.env.missingRequired', 'Missing required tools')}
          </SettingsBadge>
        ) : null}
      </div>
      {detectingEnvs && !envReport ? (
        <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2
            className="size-3.5 animate-spin motion-reduce:animate-none"
            aria-hidden="true"
          />
          {t('kvaxSetup.env.detecting', 'Checking runtime tools…')}
        </p>
      ) : null}
      {envDetectionFailed ? (
        <p role="status" className="text-xs text-destructive">
          {t(
            'kvaxSetup.env.detectFailed',
            'Could not check runtime tools. Choose Re-detect to retry.'
          )}
        </p>
      ) : null}
      {envReport ? (
        <ul className="divide-y divide-border">
          {envReport.environments.map((env) => {
            const targetId = `env:${env.id}` as const
            const version = formatEnvironmentVersion(env.version)
            const run = installer.runs[targetId]
            const running = run?.status === 'running'
            const openTerminal = (): void => void installer.openInSystemTerminal(targetId)
            const startInstall = (): void =>
              void installer.startInstall(targetId, env.installCommand)
            return (
              <li key={env.id} className="space-y-2 py-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm text-foreground">{labels[env.id]}</span>
                  <div className="flex flex-wrap items-center gap-2">
                    {env.installed ? (
                      <SettingsBadge className="whitespace-nowrap">
                        {version ? (
                          <>
                            <span className="font-mono">{version}</span> ·
                          </>
                        ) : null}
                        {t('kvaxSetup.agents.installed', 'Installed')}
                      </SettingsBadge>
                    ) : (
                      <>
                        <SettingsBadge tone="muted">
                          {t('kvaxSetup.agents.notInstalled', 'Not installed')}
                        </SettingsBadge>
                        <SetupInstallButton
                          running={running}
                          disabled={
                            !env.installCommand ||
                            (!env.prefersExternalTerminal && !env.canAutoInstall)
                          }
                          label={t('kvaxSetup.env.install', 'Install')}
                          onClick={env.prefersExternalTerminal ? openTerminal : startInstall}
                        />
                        {env.installCommand && !env.prefersExternalTerminal ? (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost-muted"
                                size="icon-xs"
                                aria-label={terminalLabel}
                                disabled={running}
                                onClick={openTerminal}
                              >
                                <SquareTerminal className="size-3.5" aria-hidden="true" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent side="top" sideOffset={4}>
                              {terminalLabel}
                            </TooltipContent>
                          </Tooltip>
                        ) : !env.installCommand ? (
                          <Button
                            type="button"
                            variant="ghost-muted"
                            size="xs"
                            onClick={(event) =>
                              openAppHttpLink(env.docsUrl, { event, destination: 'system' })
                            }
                          >
                            <ExternalLink className="size-3" aria-hidden="true" />
                            {t('kvaxSetup.agents.installGuide', 'Install guide')}
                          </Button>
                        ) : null}
                      </>
                    )}
                  </div>
                </div>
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
      ) : null}
    </section>
  )
}
