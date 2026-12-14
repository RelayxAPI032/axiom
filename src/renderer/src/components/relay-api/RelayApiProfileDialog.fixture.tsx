import { defineFixture } from '../../component-fixtures/component-fixture'
import type { RelayCodexModel, RelayKeySlotPublic } from '../../../../shared/relay-keys'
import { RelayApiProfileDialog } from './RelayApiProfileDialog'

const models: RelayCodexModel[] = [
  {
    displayName: 'gpt-6.3-astra',
    model: 'gpt-6.3-astra',
    contextWindow: 272000,
    reasoningLevels: [],
    defaultReasoningLevel: 'high',
    fast: true,
    lite: false,
    toolMode: 'default'
  },
  {
    displayName: 'gpt-6.1-sol',
    model: 'gpt-6.1-sol',
    contextWindow: 272000,
    reasoningLevels: ['low', 'medium', 'high', 'xhigh', 'max'],
    defaultReasoningLevel: 'high',
    fast: true,
    lite: false,
    toolMode: 'default'
  },
  {
    displayName: 'gpt-6.1-terra',
    model: 'gpt-6.1-terra',
    contextWindow: 272000,
    reasoningLevels: ['none', 'low', 'medium', 'high', 'xhigh', 'max'],
    defaultReasoningLevel: 'high',
    fast: true,
    lite: false,
    toolMode: 'default'
  },
  {
    displayName: 'gpt-6-astra',
    model: 'gpt-6-astra',
    contextWindow: 272000,
    reasoningLevels: ['low', 'medium', 'high', 'xhigh', 'max'],
    defaultReasoningLevel: 'high',
    fast: true,
    lite: false,
    toolMode: 'default'
  }
]

const slot: RelayKeySlotPublic = {
  id: 'fixture-relay-profile',
  channel: 'codex',
  label: 'RelayX API',
  note: 'Design preview',
  website: 'https://ai.kvax.top',
  maskedKey: '••••••••••••••••••••••••••••••••',
  createdAt: 1735689600000,
  updatedAt: 1735689600000,
  codexModels: models
}

function EditorPreview({ narrow = false }: { narrow?: boolean }): React.JSX.Element {
  return (
    <div className={narrow ? 'h-[844px]' : 'h-[1120px]'}>
      <RelayApiProfileDialog
        editor={{ channel: 'codex', slot, active: true, agentName: 'Codex' }}
        onClose={() => {}}
      />
    </div>
  )
}

export const desktop = defineFixture({
  width: 1440,
  render: () => <EditorPreview />
})

export const narrow = defineFixture({
  width: 390,
  render: () => <EditorPreview narrow />,
  interact: (frame) => {
    frame.querySelector('[aria-labelledby$="-models-title"]')?.scrollIntoView({ block: 'start' })
  }
})
