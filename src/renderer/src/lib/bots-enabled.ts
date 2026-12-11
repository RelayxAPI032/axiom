import type { AppState } from '@/store/types'

export function selectBotsEnabled(
  _state: Pick<AppState, 'settings' | 'orcaProfileAuthStatus'>
): boolean {
  return false
}
