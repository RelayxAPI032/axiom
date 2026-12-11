import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  SquareTerminal,
  Terminal
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { stripAnsiEscapeSequences } from '../../../../../shared/terminal/protocol/escape/ansi-escape-sequences'
import type { SetupInstallRun } from './use-setup-installer'

export function SetupInstallButton({
  running,
  disabled,
  label,
  onClick
}: {
  running: boolean
  disabled?: boolean
  label?: string
  onClick: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <Button
      type="button"
      variant="outline"
      size="xs"
      disabled={running || disabled}
      onClick={onClick}
    >
      {running ? (
        <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
      ) : (
        <Terminal className="size-3.5" aria-hidden="true" />
      )}
      {running
        ? t('kvaxSetup.installer.installing', 'Installing…')
        : (label ?? t('kvaxSetup.installer.install', 'Install'))}
    </Button>
  )
}

export function SetupInstallCommandBar({
  docsUrl,
  installCommand,
  terminalDisabled,
  onOpenTerminal
}: {
  docsUrl: string
  installCommand: string
  terminalDisabled: boolean
  onOpenTerminal: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) {
      return
    }
    const timeout = window.setTimeout(() => setCopied(false), 2000)
    return () => window.clearTimeout(timeout)
  }, [copied])

  async function copyCommand(): Promise<void> {
    try {
      await navigator.clipboard.writeText(installCommand)
      setCopied(true)
      toast.success(t('kvaxSetup.agents.commandCopied', 'Install command copied'))
    } catch {
      toast.error(t('kvaxSetup.agents.copyFailed', 'Could not copy the install command.'))
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/40 px-3 py-1.5">
      <code className="min-w-0 wrap-anywhere font-mono text-xs text-foreground">
        {installCommand}
      </code>
      <div className="ml-auto flex flex-wrap items-center gap-1.5">
        <Button
          type="button"
          variant="ghost-muted"
          size="xs"
          disabled={copied}
          onClick={() => void copyCommand()}
        >
          {copied ? t('kvaxSetup.agents.copied', 'Copied') : t('kvaxSetup.agents.copy', 'Copy')}
        </Button>
        <Button
          type="button"
          variant="ghost-muted"
          size="xs"
          disabled={terminalDisabled}
          onClick={onOpenTerminal}
        >
          <SquareTerminal className="size-3.5" aria-hidden="true" />
          {t('kvaxSetup.installer.systemTerminal', 'System terminal')}
        </Button>
        <Button
          type="button"
          variant="ghost-muted"
          size="xs"
          onClick={(event) => openAppHttpLink(docsUrl, { event, destination: 'system' })}
        >
          <ExternalLink className="size-3" aria-hidden="true" />
          {t('kvaxSetup.agents.installGuide', 'Install guide')}
        </Button>
      </div>
    </div>
  )
}

export function SetupInstallTerminalBox({
  run,
  onStop,
  onClose
}: {
  run: SetupInstallRun
  onStop: () => void
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const outputRef = useRef<HTMLDivElement>(null)
  const running = run.status === 'running'
  const succeeded = run.status === 'succeeded'
  const { lines, errorMessage } = run

  useEffect(() => {
    const output = outputRef.current
    if (output) {
      output.scrollTop = output.scrollHeight
    }
  }, [lines, errorMessage])

  const status = running
    ? t('kvaxSetup.installer.installing', 'Installing…')
    : succeeded
      ? t('kvaxSetup.installer.succeeded', 'Installation completed')
      : t('kvaxSetup.installer.failed', 'Installation failed')

  return (
    <div className="rounded-md border border-border bg-muted/40">
      <div className="flex items-start gap-2 border-b border-border px-3 py-1.5">
        <div role="status" className="flex shrink-0 self-center">
          {running ? (
            <Loader2
              className="size-3.5 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
          ) : succeeded ? (
            <CheckCircle2 className="size-3.5 text-status-success" aria-hidden="true" />
          ) : (
            <AlertTriangle className="size-3.5 text-destructive" aria-hidden="true" />
          )}
          <span className="sr-only">{status}</span>
        </div>
        <code className="min-w-0 flex-1 self-center wrap-anywhere font-mono text-2xs">
          {run.command ? `$ ${run.command}` : status}
        </code>
        <Button
          type="button"
          variant="ghost-muted"
          size="xs-compact"
          disabled={running && run.runId === null}
          onClick={running ? onStop : onClose}
        >
          {running
            ? t('kvaxSetup.installer.stop', 'Stop')
            : t('kvaxSetup.installer.close', 'Close')}
        </Button>
      </div>
      <div
        ref={outputRef}
        className="scrollbar-sleek max-h-36 overflow-y-auto px-3 py-2 font-mono text-2xs leading-relaxed text-foreground"
      >
        {lines.map(({ id, text }) => (
          <div key={id} className="wrap-anywhere whitespace-pre-wrap">
            {stripAnsiEscapeSequences(text)}
          </div>
        ))}
        {errorMessage ? (
          <p className="wrap-anywhere whitespace-pre-wrap text-destructive">
            {stripAnsiEscapeSequences(errorMessage)}
          </p>
        ) : run.status === 'failed' && run.exitCode !== null ? (
          <p className="text-destructive">
            {t('kvaxSetup.installer.exitCode', 'Command exited with code {{code}}.', {
              code: run.exitCode
            })}
          </p>
        ) : null}
      </div>
    </div>
  )
}
