import { useEffect, useState } from 'react'
import type { RelayKeysPublicState } from '../../../../../shared/relay-keys'

type RelayKeysSnapshot = {
  state: RelayKeysPublicState | null
  loading: boolean
  error: boolean
}

export function useRelayKeysState(): RelayKeysSnapshot & { reload: () => void } {
  const [snapshot, setSnapshot] = useState<RelayKeysSnapshot>({
    state: null,
    loading: true,
    error: false
  })
  const [request, setRequest] = useState(0)

  useEffect(() => {
    let mounted = true
    let receivedChange = false

    const load = async (): Promise<void> => {
      try {
        const api = window.api.relayKeys
        unsubscribe = api.onChanged((state) => {
          if (mounted) {
            receivedChange = true
            setSnapshot({ state, loading: false, error: false })
          }
        })
        const state = await api.getState()
        // A change event may contain newer state than the in-flight read.
        if (mounted && !receivedChange) {
          setSnapshot({ state, loading: false, error: false })
        }
      } catch {
        if (mounted && !receivedChange) {
          setSnapshot({ state: null, loading: false, error: true })
        }
      }
    }

    let unsubscribe: (() => void) | undefined
    void load()
    return () => {
      mounted = false
      unsubscribe?.()
    }
  }, [request])

  return {
    ...snapshot,
    reload: () => {
      setSnapshot({ state: null, loading: true, error: false })
      setRequest((current) => current + 1)
    }
  }
}
