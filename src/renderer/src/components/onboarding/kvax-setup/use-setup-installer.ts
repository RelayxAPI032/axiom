import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useMountedRef } from '@/hooks/useMountedRef'
import { useTranslate } from '@/i18n/use-translate'
import type {
  SetupEnvironmentReport,
  SetupInstallEvent,
  SetupInstallTargetId
} from '../../../../../shared/setup-installer'

export type SetupInstallRun = {
  status: 'idle' | 'running' | 'succeeded' | 'failed'
  runId: string | null
  command: string | null
  lines: { id: number; text: string }[]
  exitCode: number | null
  errorMessage?: string
  partialLine?: boolean
}

type InstallRuns = Partial<Record<SetupInstallTargetId, SetupInstallRun>>

function appendOutput(
  run: SetupInstallRun,
  chunk: string,
  nextLineId: () => number
): SetupInstallRun {
  if (!chunk) {
    return run
  }
  const fragments = chunk.split(/\r\n|[\r\n]/)
  const lines = [...run.lines]
  const [first = '', ...rest] = fragments
  const last = run.partialLine ? lines.pop() : undefined
  if (last) {
    lines.push({ id: last.id, text: `${last.text}${first}` })
  } else if (first) {
    lines.push({ id: nextLineId(), text: first })
  }
  for (const line of rest) {
    if (line) {
      lines.push({ id: nextLineId(), text: line })
    }
  }
  return { ...run, lines: lines.slice(-120), partialLine: Boolean(fragments.at(-1)) }
}

export function useSetupInstaller({ onInstallSucceeded }: { onInstallSucceeded: () => void }) {
  const t = useTranslate()
  const mounted = useMountedRef()
  const [envReport, setEnvReport] = useState<SetupEnvironmentReport | null>(null)
  const [detectingEnvs, setDetectingEnvs] = useState(true)
  const [envDetectionFailed, setEnvDetectionFailed] = useState(false)
  const [runs, setRuns] = useState<InstallRuns>({})
  const latestDetection = useRef(0)
  const currentRuns = useRef<InstallRuns>({})
  const lastLineId = useRef(0)

  const refreshEnvironments = useCallback(async (): Promise<void> => {
    latestDetection.current += 1
    const request = latestDetection.current
    setDetectingEnvs(true)
    try {
      const report = await window.api.setupInstaller.detectEnvironments()
      if (mounted.current && latestDetection.current === request) {
        setEnvReport(report)
        setEnvDetectionFailed(false)
      }
    } catch {
      if (mounted.current && latestDetection.current === request) {
        setEnvDetectionFailed(true)
      }
    } finally {
      if (mounted.current && latestDetection.current === request) {
        setDetectingEnvs(false)
      }
    }
  }, [mounted])

  function setRun(targetId: SetupInstallTargetId, run: SetupInstallRun | undefined): void {
    currentRuns.current = { ...currentRuns.current, [targetId]: run }
    setRuns(currentRuns.current)
  }

  const onEvent = useEffectEvent((event: SetupInstallEvent): void => {
    const { targetId, runId } = event
    const run = currentRuns.current[targetId]
    if (run?.status !== 'running' || (run.runId !== null && run.runId !== runId)) {
      return
    }
    if (event.kind === 'started') {
      setRun(targetId, { ...run, runId, command: event.command })
    } else if (event.kind === 'output') {
      setRun(
        targetId,
        appendOutput({ ...run, runId }, event.chunk, () => {
          lastLineId.current += 1
          return lastLineId.current
        })
      )
    } else {
      setRun(targetId, {
        ...run,
        runId,
        status: event.ok ? 'succeeded' : 'failed',
        exitCode: event.exitCode,
        errorMessage: event.errorMessage
      })
      if (event.ok) {
        toast.success(t('kvaxSetup.installer.succeeded', 'Installation completed'))
        void refreshEnvironments()
        onInstallSucceeded()
      }
    }
  })

  useEffect(() => {
    const unsubscribe = window.api.setupInstaller.onEvent((event) => onEvent(event))
    void refreshEnvironments()
    return unsubscribe
  }, [refreshEnvironments])

  async function startInstall(
    targetId: SetupInstallTargetId,
    commandPreview: string | null = null
  ): Promise<void> {
    if (currentRuns.current[targetId]?.status === 'running') {
      return
    }
    const pending = {
      status: 'running',
      runId: null,
      command: commandPreview,
      lines: [],
      exitCode: null
    } satisfies SetupInstallRun
    setRun(targetId, pending)
    try {
      const { runId, command } = await window.api.setupInstaller.runInstall(targetId)
      const run = currentRuns.current[targetId]
      if (mounted.current && run && (run === pending || run.runId === runId)) {
        setRun(targetId, { ...run, runId, command })
      }
    } catch (error) {
      if (mounted.current && currentRuns.current[targetId] === pending) {
        setRun(targetId, {
          ...pending,
          status: 'failed',
          errorMessage: error instanceof Error ? error.message : undefined
        })
      }
    }
  }

  async function cancelInstall(targetId: SetupInstallTargetId): Promise<void> {
    try {
      await window.api.setupInstaller.cancelInstall(targetId)
    } catch {
      toast.error(t('kvaxSetup.installer.stopFailed', 'Could not stop the installation.'))
    }
  }

  async function openInSystemTerminal(targetId: SetupInstallTargetId): Promise<void> {
    try {
      const result = await window.api.setupInstaller.openInSystemTerminal(targetId)
      if (result.ok) {
        toast.info(
          t('kvaxSetup.installer.terminalOpened', 'After the command finishes, choose Re-detect.')
        )
        return
      }
    } catch {
      // The IPC can also fail before the terminal opens.
    }
    toast.error(t('kvaxSetup.installer.terminalFailed', 'Could not open the system terminal.'))
  }

  function dismissTerminal(targetId: SetupInstallTargetId): void {
    if (currentRuns.current[targetId]?.status !== 'running') {
      setRun(targetId, undefined)
    }
  }

  return {
    envReport,
    detectingEnvs,
    envDetectionFailed,
    refreshEnvironments,
    runs,
    startInstall,
    cancelInstall,
    openInSystemTerminal,
    dismissTerminal
  }
}
