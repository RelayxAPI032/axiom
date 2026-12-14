import { describe, expect, it } from 'vitest'
import { migrateRelayKeysState } from './relay-keys-store'

describe('migrateRelayKeysState', () => {
  it('preserves dedicated profiles and converts active inheritance to independent profiles', () => {
    const createdAt = 1_000
    const updatedAt = 2_000
    const slot = (id: string, channel: string, apiKey: string) => ({
      id,
      channel,
      label: id,
      apiKey,
      createdAt,
      updatedAt
    })

    expect(
      migrateRelayKeysState({
        version: 1,
        globalActiveSlotId: 'global-active',
        channels: {
          claude: { mode: 'inherit-global', activeSlotId: 'global-active' },
          codex: { mode: 'override', activeSlotId: 'codex-active' },
          antigravity: { mode: 'override', activeSlotId: 'global-active' },
          gemini: { mode: 'inherit-global', activeSlotId: null },
          grok: { mode: 'inherit-global', activeSlotId: null },
          'openai-compat': { mode: 'override', activeSlotId: null }
        },
        slots: [
          slot('global-active', 'global', 'inherited-key'),
          slot('codex-active', 'codex', 'keep-codex-key'),
          slot('claude-inactive', 'claude', 'keep-claude-key')
        ]
      })
    ).toEqual({
      version: 2,
      codexConfigAppliedRevision: null,
      channels: {
        claude: { activeSlotId: 'migrated-claude-global-active' },
        codex: { activeSlotId: 'codex-active' },
        antigravity: { activeSlotId: null },
        gemini: { activeSlotId: 'migrated-gemini-global-active' },
        grok: { activeSlotId: 'migrated-grok-global-active' },
        'openai-compat': { activeSlotId: null }
      },
      slots: [
        slot('codex-active', 'codex', 'keep-codex-key'),
        slot('claude-inactive', 'claude', 'keep-claude-key'),
        slot('migrated-claude-global-active', 'claude', 'inherited-key'),
        slot('migrated-gemini-global-active', 'gemini', 'inherited-key'),
        slot('migrated-grok-global-active', 'grok', 'inherited-key')
      ]
    })
  })
})
