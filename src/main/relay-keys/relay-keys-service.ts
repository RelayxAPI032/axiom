import {
  LOCKED_RELAY_HOST,
  LOCKED_RELAY_ORIGIN,
  RELAY_BRAND_NAME,
  RELAY_CHANNEL_ENDPOINTS,
  buildRelayEnvForAgent,
  buildRelayTerminalShellEnv,
  mapRelayProviderChannels,
  maskRelayApiKey,
  resolveRelayChannelForAgent,
  type ImportLocalKeyInput,
  type LocalApiInspectionReport,
  type RelayChannelPublicState,
  type RelayConnectionTestInput,
  type RelayConnectionTestResult,
  type RelayKeySlotPublic,
  type RelayKeysPublicState,
  type RelayModelListInput,
  type RelayProviderChannelId,
  type UpsertRelayKeySlotInput
} from '../../shared/relay-keys'
import { getSecretStore } from '../../shared/secure-storage/secret-store'
import {
  inspectLocalAgentApiConfigs,
  readRawLocalKeyForImport
} from './relay-local-config-inspector'
import {
  parseImportLocalKeyInput,
  parseRelayChannel,
  parseRelaySlotId,
  parseUpsertRelayKeySlotInput,
  listRelayModels,
  testRelayConnection
} from './relay-keys-probe'
import {
  findSlot,
  getActiveSlotId,
  readRelayKeysState,
  resolveEffectiveSlot,
  saveRelayKeySlot,
  updateActiveSlot,
  updateRelayKeysState,
  type RelayKeysStoredState,
  type StoredRelayKeySlot
} from './relay-keys-store'
import { ensureManagedAntigravityRelayConfig } from './relay-managed-cli-configs'
import { writeCodexRelayProfileConfig } from './relay-codex-profile-config'
import {
  FALLBACK_CODEX_MODEL_CATALOG,
  loadBundledCodexModelCatalog
} from './codex-profile-model-catalog'
import { resolveCodexCommandAsync } from '../codex-cli/command'
import { getSystemCodexHomePath } from '../codex/configuration/homes/codex-home-paths'

function toPublicSlot({ apiKey, ...metadata }: StoredRelayKeySlot): RelayKeySlotPublic {
  return { ...metadata, maskedKey: maskRelayApiKey(apiKey) }
}

function toPublicState(state: RelayKeysStoredState): RelayKeysPublicState {
  const slots = state.slots.map(toPublicSlot)
  return {
    lockedOrigin: LOCKED_RELAY_ORIGIN,
    lockedHost: LOCKED_RELAY_HOST,
    brandName: RELAY_BRAND_NAME,
    encryptionAvailable: getSecretStore().isEncryptionAvailable(),
    hasAnyKey: state.slots.length > 0,
    channels: mapRelayProviderChannels<RelayChannelPublicState>((channel) => {
      const { label, description, officialBaseUrl, officialPathSuffix, agentIds } =
        RELAY_CHANNEL_ENDPOINTS[channel]
      const { activeSlotId } = state.channels[channel]
      const effective = resolveEffectiveSlot(state, channel)
      return {
        channel,
        label,
        description,
        activeSlotId,
        effectiveSlotId: effective?.id ?? null,
        effectiveSource: effective ? 'override' : 'none',
        effectiveMaskedKey: effective ? maskRelayApiKey(effective.apiKey) : null,
        hasEffectiveKey: Boolean(effective),
        officialBaseUrl,
        officialPathSuffix,
        agentIds,
        slots: slots.filter((slot) => slot.channel === channel)
      }
    })
  }
}

type RelayAgentLaunch = {
  channel: RelayProviderChannelId
  apiKey: string | null
  baseUrl: string
  env: Record<string, string>
  managedCodexHome?: string
  managedAntigravityDir?: string
}

class RelayKeysService {
  private readonly listeners = new Set<(state: RelayKeysPublicState) => void>()

  async getPublicState(): Promise<RelayKeysPublicState> {
    return toPublicState(await readRelayKeysState())
  }

  async resolveActiveKeyForChannel(channel: RelayProviderChannelId): Promise<string | null> {
    return resolveEffectiveSlot(await readRelayKeysState(), channel)?.apiKey ?? null
  }

  async resolveEffectiveKeysByChannel(): Promise<Record<RelayProviderChannelId, string | null>> {
    const state = await readRelayKeysState()
    return mapRelayProviderChannels(
      (channel) => resolveEffectiveSlot(state, channel)?.apiKey ?? null
    )
  }

  async resolveAgentRelayLaunch(agent: string): Promise<RelayAgentLaunch> {
    const channel = resolveRelayChannelForAgent(agent)
    const state =
      channel === 'codex'
        ? (
            await updateRelayKeysState(async (state) => {
              const active = resolveEffectiveSlot(state, 'codex')
              if (!active) {
                return false
              }
              const initialize = state.codexConfigAppliedRevision === null
              await this.applyCodexProfile(state, initialize ? null : active, !initialize)
              if (initialize) {
                state.codexConfigAppliedRevision = 1
              }
              return initialize
            })
          ).state
        : await readRelayKeysState()
    const slot = resolveEffectiveSlot(state, channel)
    const apiKey = slot?.apiKey ?? null
    const { defaultModel, contextWindow, maxOutputTokens, reasoningEffort } = slot ?? {}
    const overrides = { defaultModel, contextWindow, maxOutputTokens, reasoningEffort }
    const baseUrl = RELAY_CHANNEL_ENDPOINTS[channel].officialBaseUrl
    if (channel === 'codex') {
      const codexHome = slot ? getSystemCodexHomePath() : undefined
      return {
        channel,
        apiKey,
        baseUrl,
        env:
          apiKey && codexHome
            ? { ...buildRelayEnvForAgent(agent, apiKey, overrides), CODEX_HOME: codexHome }
            : {},
        ...(codexHome ? { managedCodexHome: codexHome } : {})
      }
    }
    if (channel === 'antigravity') {
      const { geminiDir, env } = await ensureManagedAntigravityRelayConfig(apiKey, overrides)
      return { channel, apiKey, baseUrl, env, managedAntigravityDir: geminiDir }
    }
    return { channel, apiKey, baseUrl, env: buildRelayEnvForAgent(agent, apiKey, overrides) }
  }

  async getTerminalShellInjectionEnv(): Promise<Record<string, string>> {
    await this.resolveAgentRelayLaunch('codex')
    return buildRelayTerminalShellEnv(await this.resolveEffectiveKeysByChannel())
  }

  listModels(input: RelayModelListInput): Promise<string[]> {
    return listRelayModels(input)
  }

  inspectLocalConfigs(): Promise<LocalApiInspectionReport> {
    return inspectLocalAgentApiConfigs()
  }

  async importLocalKey(input: ImportLocalKeyInput): Promise<RelayKeysPublicState> {
    const { agentId, targetChannel, label } = parseImportLocalKeyInput(input)
    const local = await readRawLocalKeyForImport(agentId)
    if (!local) {
      throw new Error(`No local API key was found for ${agentId}.`)
    }
    return this.upsertSlot({
      ...local,
      channel: targetChannel,
      label: label ?? `${RELAY_BRAND_NAME} (Imported)`,
      activate: true
    })
  }

  async upsertSlot(input: UpsertRelayKeySlotInput): Promise<RelayKeysPublicState> {
    const parsed = parseUpsertRelayKeySlotInput(input)
    let previous: StoredRelayKeySlot | null = null
    let applyProfile = false
    const result = await updateRelayKeysState(async (state) => {
      previous = resolveEffectiveSlot(state, 'codex') ?? null
      const savedId = saveRelayKeySlot(state, parsed)
      if (parsed.channel === 'codex' && state.channels.codex.activeSlotId === savedId) {
        state.codexConfigAppliedRevision = (state.codexConfigAppliedRevision ?? 0) + 1
        applyProfile = true
      }
      if (applyProfile) {
        await this.applyCodexProfile(state, previous)
      }
      return true
    })
    return this.publishState(result)
  }

  async deleteSlot(slotId: string): Promise<RelayKeysPublicState> {
    const id = parseRelaySlotId(slotId)
    let previous: StoredRelayKeySlot | null = null
    let applyProfile = false
    const result = await updateRelayKeysState(async (state) => {
      previous = resolveEffectiveSlot(state, 'codex') ?? null
      const slot = state.slots.find((entry) => entry.id === id)
      if (!slot) {
        return false
      }
      state.slots = state.slots.filter((entry) => entry.id !== id)
      if (getActiveSlotId(state, slot.channel) === id) {
        updateActiveSlot(state, slot.channel, null)
        if (slot.channel === 'codex') {
          state.codexConfigAppliedRevision = (state.codexConfigAppliedRevision ?? 0) + 1
          applyProfile = true
        }
      }
      if (applyProfile) {
        await this.applyCodexProfile(state, previous)
      }
      return true
    })
    return this.publishState(result)
  }

  async setActiveSlot(
    channel: RelayProviderChannelId,
    slotId: string | null
  ): Promise<RelayKeysPublicState> {
    const validatedChannel = parseRelayChannel(channel)
    const id = slotId === null ? null : parseRelaySlotId(slotId)
    let previous: StoredRelayKeySlot | null = null
    const result = await updateRelayKeysState(async (state) => {
      previous = resolveEffectiveSlot(state, 'codex') ?? null
      if (id !== null && !findSlot(state, validatedChannel, id)) {
        throw new Error('Relay key slot was not found in this channel')
      }
      if (getActiveSlotId(state, validatedChannel) === id) {
        return false
      }
      updateActiveSlot(state, validatedChannel, id)
      if (validatedChannel === 'codex') {
        state.codexConfigAppliedRevision = (state.codexConfigAppliedRevision ?? 0) + 1
        await this.applyCodexProfile(state, previous)
      }
      return true
    })
    return this.publishState(result)
  }

  testConnection(input: RelayConnectionTestInput): Promise<RelayConnectionTestResult> {
    return testRelayConnection(input, async (update) =>
      this.publishState(await updateRelayKeysState(update))
    )
  }

  onChanged(listener: (state: RelayKeysPublicState) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private async publishState({
    state,
    changed
  }: {
    state: RelayKeysStoredState
    changed: boolean
  }): Promise<RelayKeysPublicState> {
    const publicState = toPublicState(state)
    this.notifyChanged(publicState, changed)
    return publicState
  }

  private async applyCodexProfile(
    state: RelayKeysStoredState,
    previous: StoredRelayKeySlot | null,
    routingOnly = false
  ): Promise<boolean> {
    const slot = resolveEffectiveSlot(state, 'codex') ?? null
    const codexHome = getSystemCodexHomePath()
    const catalog = async () => {
      try {
        return await loadBundledCodexModelCatalog(
          await resolveCodexCommandAsync(),
          [],
          { ...process.env, CODEX_HOME: codexHome, ORCA_BACKGROUND_LAUNCH: '1' },
          process.cwd()
        )
      } catch {
        return FALLBACK_CODEX_MODEL_CATALOG
      }
    }
    return writeCodexRelayProfileConfig(slot, codexHome, catalog, () => true, previous, routingOnly)
  }

  private notifyChanged(state: RelayKeysPublicState, changed: boolean): void {
    if (!changed) {
      return
    }
    for (const listener of this.listeners) {
      try {
        listener(state)
      } catch {
        console.warn('[relay-keys] Could not notify a state listener')
      }
    }
  }
}

let service: RelayKeysService | undefined

export function getRelayKeysService(): RelayKeysService {
  return (service ??= new RelayKeysService())
}
