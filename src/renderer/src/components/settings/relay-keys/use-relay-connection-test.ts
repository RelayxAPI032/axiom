import { useState } from 'react'
import { useMountedRef } from '@/hooks/useMountedRef'
import type {
  RelayConnectionTestInput,
  RelayConnectionTestResult
} from '../../../../../shared/relay-keys'

type ConnectionTest = { result: RelayConnectionTestResult | null; pending: boolean; error: boolean }

const IDLE_TEST: ConnectionTest = { result: null, pending: false, error: false }

export function useRelayConnectionTest() {
  const mounted = useMountedRef()
  const [test, setTest] = useState<ConnectionTest>(IDLE_TEST)

  async function run(input: RelayConnectionTestInput): Promise<void> {
    if (test.pending) {
      return
    }
    setTest({ result: null, pending: true, error: false })
    try {
      const result = await window.api.relayKeys.testConnection(input)
      if (mounted.current) {
        setTest({ result, pending: false, error: false })
      }
    } catch {
      if (mounted.current) {
        setTest({ result: null, pending: false, error: true })
      }
    }
  }

  return { ...test, run, reset: () => setTest(IDLE_TEST) }
}
