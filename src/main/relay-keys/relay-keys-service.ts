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
  type RelayChannelId,
  type RelayChannelMode,
  type RelayChannelPublicState,
  type RelayConnectionTestInput,
  type RelayConnectionTestResult,
  type RelayKeySlotPublic,
  type RelayKeysPublicState,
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
  parseRelayChannelMode,
  parseRelayProviderChannel,
  parseRelaySlotId,
  parseUpsertRelayKeySlotInput,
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
import {
  ensureManagedAntigravityRelayConfig,
  ensureManagedCodexRelayConfig
} from './relay-managed-cli-configs'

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
    globalActiveSlotId: state.globalActiveSlotId,
    globalSlots: slots.filter((slot) => slot.channel === 'global'),
    channels: mapRelayProviderChannels<RelayChannelPublicState>((channel) => {
      const { label, description, officialBaseUrl, officialPathSuffix, agentIds } =
        RELAY_CHANNEL_ENDPOINTS[channel]
      const { mode, activeSlotId } = state.channels[channel]
      const effective = resolveEffectiveSlot(state, channel)
      return {
        channel,
        label,
        description,
        mode,
        activeSlotId,
        effectiveSlotId: effective?.id ?? null,
        effectiveSource: effective
          ? effective.channel === 'global'
            ? 'global'
            : 'override'
          : 'none',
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
    const slot = resolveEffectiveSlot(await readRelayKeysState(), channel)
    const apiKey = slot?.apiKey ?? null
    const { defaultModel, contextWindow, maxOutputTokens, reasoningEffort } = slot ?? {}
    const overrides = { defaultModel, contextWindow, maxOutputTokens, reasoningEffort }
    const baseUrl = RELAY_CHANNEL_ENDPOINTS[channel].officialBaseUrl
    if (channel === 'codex') {
      const { codexHome, env } = await ensureManagedCodexRelayConfig(apiKey, overrides)
      return { channel, apiKey, baseUrl, env, managedCodexHome: codexHome }
    }
    if (channel === 'antigravity') {
      const { geminiDir, env } = await ensureManagedAntigravityRelayConfig(apiKey, overrides)
      return { channel, apiKey, baseUrl, env, managedAntigravityDir: geminiDir }
    }
    return { channel, apiKey, baseUrl, env: buildRelayEnvForAgent(agent, apiKey, overrides) }
  }

  async getTerminalShellInjectionEnv(): Promise<Record<string, string>> {
    return buildRelayTerminalShellEnv(await this.resolveEffectiveKeysByChannel())
  }

  upsertSlot(input: UpsertRelayKeySlotInput): Promise<RelayKeysPublicState> {
    return this.saveSlot(input)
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
    return this.saveSlot(
      {
        ...local,
        channel: targetChannel,
        label: label ?? `${RELAY_BRAND_NAME} (Imported)`,
        activate: true
      },
      true
    )
  }

  private async saveSlot(
    input: UpsertRelayKeySlotInput,
    useOverride = false
  ): Promise<RelayKeysPublicState> {
    const parsed = parseUpsertRelayKeySlotInput(input)
    const { channel } = parsed
    return this.updateState((state) => {
      saveRelayKeySlot(state, parsed)
      if (useOverride && channel !== 'global') {
        state.channels[channel].mode = 'override'
      }
      return true
    })
  }

  async deleteSlot(slotId: string): Promise<RelayKeysPublicState> {
    const id = parseRelaySlotId(slotId)
    return this.updateState((state) => {
      const slot = state.slots.find((entry) => entry.id === id)
      if (!slot) {
        return false
      }
      state.slots = state.slots.filter((entry) => entry.id !== id)
      if (getActiveSlotId(state, slot.channel) === id) {
        updateActiveSlot(state, slot.channel, null)
      }
      return true
    })
  }

  async setActiveSlot(
    channel: RelayChannelId,
    slotId: string | null
  ): Promise<RelayKeysPublicState> {
    const validatedChannel = parseRelayChannel(channel)
    const id = slotId === null ? null : parseRelaySlotId(slotId)
    return this.updateState((state) => {
      if (id !== null && !findSlot(state, validatedChannel, id)) {
        throw new Error('Relay key slot was not found in this channel')
      }
      if (getActiveSlotId(state, validatedChannel) === id) {
        return false
      }
      updateActiveSlot(state, validatedChannel, id)
      return true
    })
  }

  async setChannelMode(
    channel: RelayProviderChannelId,
    mode: RelayChannelMode
  ): Promise<RelayKeysPublicState> {
    const validatedChannel = parseRelayProviderChannel(channel)
    const validatedMode = parseRelayChannelMode(mode)
    return this.updateState((state) => {
      const settings = state.channels[validatedChannel]
      if (settings.mode === validatedMode) {
        return false
      }
      settings.mode = validatedMode
      return true
    })
  }

  testConnection(input: RelayConnectionTestInput): Promise<RelayConnectionTestResult> {
    return testRelayConnection(input, (update) => this.updateState(update))
  }

  onChanged(listener: (state: RelayKeysPublicState) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private async updateState(
    update: (state: RelayKeysStoredState) => boolean
  ): Promise<RelayKeysPublicState> {
    const { state, changed } = await updateRelayKeysState(update)
    const publicState = toPublicState(state)
    if (changed) {
      for (const listener of this.listeners) {
        try {
          listener(publicState)
        } catch {
          console.warn('[relay-keys] Could not notify a state listener')
        }
      }
    }
    return publicState
  }
}

let service: RelayKeysService | undefined

export function getRelayKeysService(): RelayKeysService {
  return (service ??= new RelayKeysService())
}
