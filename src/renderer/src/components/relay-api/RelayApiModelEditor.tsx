import { useId } from 'react'
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ChevronDown, GripVertical, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { usePrefersReducedMotion } from '@/hooks/theme/usePrefersReducedMotion'
import { cn } from '@/lib/class-names'
import type { RelayCodexReasoningLevel } from '../../../../shared/relay-keys'
import { RelayApiModelOption } from './RelayApiModelOption'
import {
  isRelayModelNameValid,
  parseRelayTokens,
  RELAY_EDITOR_REASONING_LEVELS,
  summarizeRelayReasoningLevels,
  type RelayApiModelDraft
} from './relay-api-model-draft'

function ModelRow({
  model,
  disabled,
  validate,
  update,
  remove
}: {
  model: RelayApiModelDraft
  disabled: boolean
  validate: boolean
  update: (patch: Partial<RelayApiModelDraft>) => void
  remove: () => void
}) {
  const t = useTranslate()
  const id = useId()
  const reduceMotion = usePrefersReducedMotion()
  const {
    setNodeRef,
    setActivatorNodeRef,
    attributes,
    listeners,
    transform,
    transition,
    isDragging
  } = useSortable({ id: model.id, disabled })
  const label =
    model.displayName || model.model || t('relayApi.editor.unnamedModel', 'Untitled model')
  const context = parseRelayTokens(model.contextWindow)
  const invalidContext = context === null || context > 10000000
  const invalidName = !model.displayName.trim() || model.displayName.trim().length > 120
  const invalidModel = !isRelayModelNameValid(model.model)
  const error = validate && (invalidContext || invalidName || invalidModel)
  const booleanOptions = [
    { value: 'on', label: t('relayApi.editor.enabled', 'On') },
    { value: 'off', label: t('relayApi.editor.disabled', 'Off') }
  ]
  const levelLabels: Record<RelayCodexReasoningLevel, string> = {
    none: t('relayApi.editor.none', 'None'),
    minimal: t('relayApi.editor.minimal', 'Minimal'),
    low: t('relayApi.editor.low', 'Low'),
    medium: t('relayApi.editor.medium', 'Medium'),
    high: t('relayApi.editor.high', 'High'),
    xhigh: t('relayApi.editor.xhigh', 'Extra high'),
    max: t('relayApi.editor.max', 'Maximum')
  }
  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition: reduceMotion ? undefined : transition
      }}
      className={cn(
        'relative min-w-0 rounded-lg border border-border bg-background px-2 py-1.5',
        isDragging && 'z-10 bg-card shadow-xs'
      )}
    >
      <div className="grid min-w-0 grid-cols-[1.5rem_minmax(0,1fr)_1.5rem] gap-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              ref={setActivatorNodeRef}
              {...attributes}
              {...listeners}
              type="button"
              variant="ghost-muted"
              size="icon-xs"
              className="mt-5 touch-none cursor-grab self-start active:cursor-grabbing"
              disabled={disabled}
              aria-label={t('relayApi.editor.reorderModel', 'Reorder {{model}}', { model: label })}
            >
              <GripVertical className="size-4" aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {t('relayApi.editor.reorderModel', 'Reorder {{model}}', { model: label })}
          </TooltipContent>
        </Tooltip>
        <div className="min-w-0 space-y-1.5">
          <div className="grid min-w-0 grid-cols-1 gap-2 @[40rem]/relay-editor:grid-cols-2 @[60rem]/relay-editor:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(6.5rem,0.45fr)_minmax(9rem,0.8fr)]">
            <div className="min-w-0 space-y-1">
              <Label htmlFor={`${id}-name`} variant="settings" className="min-w-0">
                {t('relayApi.editor.displayName', 'Menu display name')}
              </Label>
              <Input
                id={`${id}-name`}
                value={model.displayName}
                density="compact"
                maxLength={120}
                disabled={disabled}
                aria-invalid={validate && invalidName}
                aria-describedby={error ? `${id}-error` : undefined}
                placeholder={t(
                  'relayApi.editor.displayNamePlaceholder',
                  'Name shown in the model menu'
                )}
                onChange={(event) => update({ displayName: event.target.value })}
              />
            </div>
            <div className="min-w-0 space-y-1">
              <Label htmlFor={`${id}-model`} variant="settings" className="min-w-0">
                {t('relayApi.editor.requestModel', 'Actual request model')}
              </Label>
              <Input
                id={`${id}-model`}
                variant="code"
                density="compact"
                value={model.model}
                maxLength={256}
                disabled={disabled}
                aria-invalid={validate && invalidModel}
                aria-describedby={error ? `${id}-error` : undefined}
                placeholder={t('relayApi.editor.modelPlaceholder', 'e.g. gpt-6.1-sol')}
                onChange={(event) => update({ model: event.target.value })}
              />
            </div>
            <div className="min-w-0 space-y-1">
              <Label htmlFor={`${id}-context`} variant="settings" className="min-w-0">
                {t('relayApi.editor.contextWindow', 'Context window')}
              </Label>
              <Input
                id={`${id}-context`}
                variant="code"
                density="compact"
                inputMode="numeric"
                value={model.contextWindow}
                disabled={disabled}
                aria-invalid={validate && invalidContext}
                aria-describedby={error ? `${id}-error` : undefined}
                onChange={(event) => update({ contextWindow: event.target.value })}
              />
            </div>
            <div className="min-w-0 space-y-1">
              <Label id={`${id}-levels`} variant="settings" className="min-w-0">
                {t('relayApi.editor.reasoningLevels', 'Reasoning levels')}
              </Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    disabled={disabled}
                    aria-labelledby={`${id}-levels ${id}-level-value`}
                    className="h-7 min-w-0 w-full justify-between"
                  >
                    <span id={`${id}-level-value`} className="min-w-0 truncate">
                      {model.reasoningLevels.length
                        ? summarizeRelayReasoningLevels(model.reasoningLevels, levelLabels)
                        : t('relayApi.editor.notSet', 'Not set')}
                    </span>
                    <ChevronDown
                      className="size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-64">
                  <div className="space-y-3">
                    <p className="text-xs text-muted-foreground">
                      {t('relayApi.editor.reasoningHelp', 'Choose the levels this model supports.')}
                    </p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="w-full justify-start"
                      onClick={() => update({ reasoningLevels: [], defaultReasoningLevel: 'high' })}
                    >
                      {t('relayApi.editor.notSet', 'Not set')}
                    </Button>
                    <div className="grid grid-cols-2 gap-3">
                      {RELAY_EDITOR_REASONING_LEVELS.map((level) => (
                        <Label key={level} variant="dialog">
                          <Checkbox
                            checked={model.reasoningLevels.includes(level)}
                            onCheckedChange={(checked) => {
                              const levels = RELAY_EDITOR_REASONING_LEVELS.filter((item) =>
                                item === level
                                  ? checked === true
                                  : model.reasoningLevels.includes(item)
                              )
                              update({
                                reasoningLevels: levels,
                                defaultReasoningLevel:
                                  levels.length === 0 ||
                                  levels.includes(model.defaultReasoningLevel)
                                    ? model.defaultReasoningLevel
                                    : levels.includes('high')
                                      ? 'high'
                                      : levels[0]
                              })
                            }}
                          />
                          {levelLabels[level]}
                        </Label>
                      ))}
                    </div>
                  </div>
                </PopoverContent>
              </Popover>
            </div>
          </div>
          <div className="grid min-w-0 grid-cols-2 gap-x-3 gap-y-2 @[40rem]/relay-editor:flex @[40rem]/relay-editor:flex-wrap @[40rem]/relay-editor:items-center @[40rem]/relay-editor:gap-x-4 @[40rem]/relay-editor:gap-y-1.5">
            <RelayApiModelOption
              label={t('relayApi.editor.fast', 'Fast')}
              value={model.fast ? 'on' : 'off'}
              options={booleanOptions}
              disabled={disabled}
              onChange={(value) => update({ fast: value === 'on' })}
            />
            <RelayApiModelOption
              label={t('relayApi.editor.lite', 'Lite')}
              value={model.lite ? 'on' : 'off'}
              options={booleanOptions}
              disabled={disabled}
              onChange={(value) => update({ lite: value === 'on' })}
            />
            <RelayApiModelOption
              label={t('relayApi.editor.toolMode', 'Tool mode')}
              value={model.toolMode}
              disabled={disabled}
              options={[
                { value: 'default', label: t('relayApi.editor.default', 'Default') },
                { value: 'direct', label: t('relayApi.editor.direct', 'Direct') },
                { value: 'code_mode_only', label: t('relayApi.editor.codeOnly', 'Code only') }
              ]}
              onChange={(value) => {
                if (value === 'default' || value === 'direct' || value === 'code_mode_only') {
                  update({ toolMode: value })
                }
              }}
            />
            {model.reasoningLevels.length > 0 ? (
              <RelayApiModelOption
                label={t('relayApi.editor.defaultEffort', 'Default effort')}
                value={model.defaultReasoningLevel}
                options={model.reasoningLevels.map((value) => ({
                  value,
                  label: levelLabels[value]
                }))}
                disabled={disabled}
                onChange={(value) => {
                  const level = model.reasoningLevels.find((item) => item === value)
                  if (level) {
                    update({ defaultReasoningLevel: level })
                  }
                }}
              />
            ) : null}
          </div>
          {error ? (
            <p id={`${id}-error`} role="alert" className="text-xs text-destructive">
              {t(
                'relayApi.editor.modelError',
                'Enter both model names and a context window between 1 and 10,000,000.'
              )}
            </p>
          ) : null}
        </div>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost-muted-destructive"
              size="icon-xs"
              className="mt-5 self-start"
              disabled={disabled}
              onClick={remove}
              aria-label={t('relayApi.editor.deleteModel', 'Delete {{model}}', { model: label })}
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {t('relayApi.editor.deleteModel', 'Delete {{model}}', { model: label })}
          </TooltipContent>
        </Tooltip>
      </div>
    </div>
  )
}

export function RelayApiModelEditor({
  models,
  setModels,
  disabled,
  validate
}: {
  models: RelayApiModelDraft[]
  setModels: React.Dispatch<React.SetStateAction<RelayApiModelDraft[]>>
  disabled: boolean
  validate: boolean
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={({ active, over }) => {
        if (disabled || !over || active.id === over.id) {
          return
        }
        setModels((current) =>
          arrayMove(
            current,
            current.findIndex(({ id }) => id === active.id),
            current.findIndex(({ id }) => id === over.id)
          )
        )
      }}
    >
      <SortableContext items={models.map(({ id }) => id)} strategy={verticalListSortingStrategy}>
        <div className="min-w-0 space-y-2">
          {models.map((model) => (
            <ModelRow
              key={model.id}
              model={model}
              disabled={disabled}
              validate={validate}
              update={(patch) =>
                setModels((current) =>
                  current.map((item) => (item.id === model.id ? { ...item, ...patch } : item))
                )
              }
              remove={() => setModels((current) => current.filter(({ id }) => id !== model.id))}
            />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  )
}
