import { describe, expect, it } from 'vitest'
import { migrateRelayKeysState } from './relay-keys-store'

describe('migrateRelayKeysState', () => {
  it('preserves dedicated profiles and converts active inheritance to independent profiles', () => {
    const createdAt = 1_000
    const updatedAt = 2_000
    const slot = (id: string, channel: string, apiKey: string, label = id) => ({
      id,
      channel,
      label,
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
        slot('migrated-claude-global-active', 'claude', 'inherited-key', 'global-active'),
        slot('migrated-gemini-global-active', 'gemini', 'inherited-key', 'global-active'),
        slot('migrated-grok-global-active', 'grok', 'inherited-key', 'global-active')
      ]
    })
  })

  it('preserves v2 profiles saved before Codex configuration revisions existed', () => {
    const previous = {
      version: 2,
      channels: {
        claude: { activeSlotId: null },
        codex: { activeSlotId: 'codex-active' },
        antigravity: { activeSlotId: null },
        gemini: { activeSlotId: null },
        grok: { activeSlotId: null },
        'openai-compat': { activeSlotId: null }
      },
      slots: [
        {
          id: 'codex-active',
          channel: 'codex',
          label: 'Dedicated Codex',
          apiKey: 'synthetic-codex-key',
          createdAt: 1_000,
          updatedAt: 2_000
        }
      ]
    }
    expect(migrateRelayKeysState(previous)).toEqual({
      ...previous,
      codexConfigAppliedRevision: null
    })
  })
})
