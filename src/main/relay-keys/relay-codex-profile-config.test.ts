import { describe, expect, it } from 'vitest'
import { parse as parseToml } from 'smol-toml'
import { renderCodexRelayProfileConfig } from './relay-codex-profile-config'
import type { StoredRelayKeySlot } from './relay-keys-store'

describe('Codex relay profile configuration', () => {
  it('preserves unrelated TOML and manual edits when replacing or clearing owned settings', () => {
    const original = [
      '# user configuration',
      'model = "previous" # model note',
      'model_reasoning_effort = "xhigh" # reasoning note',
      'model_providers = { relayx_api = { base_url = "https://example.invalid", custom = "keep" }, other = { name = "Other" } } # provider note',
      '[mcp_servers.personal]',
      'command = "personal-tool"',
      ''
    ].join('\r\n')
    const profile: StoredRelayKeySlot = {
      id: 'test-profile',
      channel: 'codex',
      label: 'Test',
      apiKey: 'synthetic-secret',
      createdAt: 1,
      updatedAt: 1,
      defaultModel: 'test-model',
      contextWindow: 800_000,
      reasoningEffort: 'high'
    }
    const applied = renderCodexRelayProfileConfig(original, profile)
    const config = parseToml(applied)
    expect(config.model).toBe('test-model')
    expect(config.model_reasoning_effort).toBe('high')
    expect(config.model_providers).toEqual({
      relayx_api: {
        base_url: 'https://ai.kvax.top/v1',
        custom: 'keep',
        name: 'RelayX API',
        wire_api: 'responses',
        requires_openai_auth: false,
        env_key: 'OPENAI_API_KEY'
      },
      other: { name: 'Other' }
    })
    expect(applied).toContain('# model note\r\n')
    expect(applied).toContain('# provider note\r\n')
    expect(applied).toContain('[mcp_servers.personal]\r\ncommand = "personal-tool"\r\n')
    expect(applied).not.toContain('synthetic-secret')

    const manual = applied.replace(
      'model_reasoning_effort = "high"',
      'model_reasoning_effort = "xhigh"'
    )
    expect(renderCodexRelayProfileConfig(manual, { ...profile, label: 'Renamed' }, profile)).toBe(
      manual
    )
    expect(
      renderCodexRelayProfileConfig(
        manual.replace('https://ai.kvax.top/v1', 'https://example.invalid'),
        { ...profile, defaultModel: 'unselected', reasoningEffort: 'low' },
        profile,
        true
      )
    ).toBe(manual)
    const cleared = renderCodexRelayProfileConfig(manual, null, profile)
    const after = parseToml(cleared)
    expect(after.model).toBeUndefined()
    expect(after.model_provider).toBeUndefined()
    expect(after.model_context_window).toBeUndefined()
    expect(after.model_reasoning_effort).toBe('xhigh')
    expect(after.mcp_servers).toEqual({ personal: { command: 'personal-tool' } })
    expect(after.model_providers).toEqual(config.model_providers)
    expect(cleared).toContain('# model note\r\n')
  })
})
