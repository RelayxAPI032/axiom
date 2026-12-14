import { ArrowLeft, Download, Info, Loader2, Plus } from 'lucide-react'
import { SettingsSegmentedControl } from '@/components/settings/form-controls/SettingsFormControls'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { RelayReasoningEffort } from '../../../../shared/relay-keys'
import { RelayApiModelEditor } from './RelayApiModelEditor'
import { RelayApiProfileFields } from './RelayApiProfileFields'
import { createRelayApiModelDraft } from './relay-api-model-draft'
import {
  useRelayApiProfileEditor,
  type RelayApiProfileEditor
} from './use-relay-api-profile-editor'
export type { RelayApiProfileEditor } from './use-relay-api-profile-editor'

export function RelayApiProfileDialog({
  editor,
  onClose
}: {
  editor: RelayApiProfileEditor
  onClose: () => void
  onCloseAutoFocus?: (event: Event) => void
}): React.JSX.Element {
  const state = useRelayApiProfileEditor(editor, onClose)
  const {
    id,
    t,
    slot,
    active,
    isCodex,
    agentName,
    defaultModel,
    setDefaultModel,
    context,
    setContext,
    output,
    setOutput,
    reasoning,
    setReasoning,
    models,
    setModels,
    validateForm,
    saving,
    loadingModels,
    modelListError,
    modelListStatus,
    modelLimitReached,
    saveError,
    invalidContext,
    invalidOutput,
    busy,
    save,
    fetchModels
  } = state

  return (
    <section
      className="@container/relay-editor flex h-full min-h-0 min-w-0 flex-col bg-background text-foreground"
      aria-labelledby={`${id}-title`}
    >
      <header className="flex shrink-0 items-center gap-3 border-b border-border px-4 py-2 @[48rem]/relay-editor:px-5">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={saving}
              onClick={onClose}
              aria-label={t('relayApi.editor.back', 'Back to profiles')}
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{t('relayApi.editor.back', 'Back to profiles')}</TooltipContent>
        </Tooltip>
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 id={`${id}-title`} className="truncate text-lg font-semibold">
            {slot
              ? t('relayApi.editor.editTitle', 'Edit {{name}}', { name: slot.label })
              : t('relayApi.editor.addTitle', 'Add API profile')}
          </h1>
          <span className="text-sm text-muted-foreground">{agentName}</span>
        </div>
      </header>
      <form
        noValidate
        className="flex min-h-0 min-w-0 flex-1 flex-col"
        onSubmit={(event) => void save(event)}
        onKeyDown={(event) => {
          if (
            event.key === 'Escape' &&
            !event.defaultPrevented &&
            !event.nativeEvent.isComposing &&
            !saving
          ) {
            event.preventDefault()
            onClose()
          }
        }}
      >
        <div className="scrollbar-sleek min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto">
          <div className="mx-auto w-full min-w-0 max-w-7xl space-y-3 px-4 py-3 @[48rem]/relay-editor:space-y-2 @[48rem]/relay-editor:px-5">
            <div className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-xs leading-4">
              <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <p>
                {active
                  ? t(
                      'relayApi.editor.activeNotice',
                      'This profile is currently in use. Saving updates its configuration. Open a new {{agent}} session to use the changes.',
                      { agent: agentName }
                    )
                  : t(
                      'relayApi.editor.profileNotice',
                      'Configure this profile for {{agent}}. You can select it from your saved API profiles after saving.',
                      { agent: agentName }
                    )}
              </p>
            </div>
            <RelayApiProfileFields state={state} />
            {isCodex ? (
              <section className="min-w-0 space-y-2" aria-labelledby={`${id}-models-title`}>
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="space-y-1">
                    <h2 id={`${id}-models-title`} className="text-base font-semibold">
                      {t('relayApi.editor.modelList', 'Model list')}
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        {models.length}
                      </span>
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      {t(
                        'relayApi.editor.modelsHelp',
                        'The first model is the default. Restart Codex after changing this list.'
                      )}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => void fetchModels()}
                    >
                      {loadingModels ? (
                        <Loader2
                          className="size-4 animate-spin motion-reduce:animate-none"
                          aria-hidden="true"
                        />
                      ) : (
                        <Download className="size-4" aria-hidden="true" />
                      )}
                      {t('relayApi.editor.fetchModels', 'Fetch model list')}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={saving || modelLimitReached}
                      onClick={() =>
                        setModels((current) => [...current, createRelayApiModelDraft()])
                      }
                    >
                      <Plus className="size-4" aria-hidden="true" />
                      {t('relayApi.editor.addModel', 'Add manually')}
                    </Button>
                  </div>
                </div>
                {modelLimitReached ? (
                  <p className="text-xs text-muted-foreground">
                    {t(
                      'relayApi.editor.modelLimit',
                      'This profile has reached its limit of 1,000 models. Remove a model to add another.'
                    )}
                  </p>
                ) : null}
                {modelListError ? (
                  <p role="alert" className="text-xs text-destructive">
                    {t(
                      'relayApi.editor.fetchModelsFailed',
                      'Could not fetch models. Check the key and try again, or add a model manually.'
                    )}
                  </p>
                ) : null}
                {modelListStatus ? (
                  <p role="status" className="text-xs text-muted-foreground">
                    {modelListStatus}
                  </p>
                ) : null}
                {models.length ? (
                  <RelayApiModelEditor
                    models={models}
                    setModels={setModels}
                    disabled={saving}
                    validate={validateForm}
                  />
                ) : (
                  <div className="rounded-lg border border-dashed border-border px-4 py-8 text-center">
                    <p className="text-sm text-muted-foreground">
                      {t(
                        'relayApi.editor.modelsEmpty',
                        'Fetch available models or add your first model manually.'
                      )}
                    </p>
                  </div>
                )}
              </section>
            ) : (
              <section className="space-y-5" aria-labelledby={`${id}-model-settings`}>
                <h2 id={`${id}-model-settings`} className="text-base font-semibold">
                  {t('relayApi.editor.modelSettings', 'Model settings')}
                </h2>
                <div className="space-y-2">
                  <Label htmlFor={`${id}-model`}>
                    {t('relayApi.editor.defaultModel', 'Default model')}
                  </Label>
                  <Input
                    id={`${id}-model`}
                    variant="code"
                    value={defaultModel}
                    disabled={saving}
                    onChange={(event) => setDefaultModel(event.target.value)}
                  />
                </div>
                <div className="grid min-w-0 grid-cols-1 gap-4 @[40rem]/relay-editor:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor={`${id}-context`}>
                      {t('relayApi.editor.contextWindow', 'Context window')}
                    </Label>
                    <Input
                      id={`${id}-context`}
                      variant="code"
                      inputMode="numeric"
                      value={context}
                      disabled={saving}
                      aria-invalid={validateForm && invalidContext}
                      onChange={(event) => setContext(event.target.value)}
                    />
                    {validateForm && invalidContext ? (
                      <p className="text-xs text-destructive">
                        {t('relayApi.editor.numberError', 'Enter a positive whole number.')}
                      </p>
                    ) : null}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`${id}-output`}>
                      {t('relayApi.editor.maxOutput', 'Max output tokens')}
                    </Label>
                    <Input
                      id={`${id}-output`}
                      variant="code"
                      inputMode="numeric"
                      value={output}
                      disabled={saving}
                      aria-invalid={validateForm && invalidOutput}
                      onChange={(event) => setOutput(event.target.value)}
                    />
                    {validateForm && invalidOutput ? (
                      <p className="text-xs text-destructive">
                        {t('relayApi.editor.numberError', 'Enter a positive whole number.')}
                      </p>
                    ) : null}
                  </div>
                </div>
                <div className="space-y-2">
                  <Label id={`${id}-reasoning`}>
                    {t('relayApi.editor.reasoningEffort', 'Reasoning effort')}
                  </Label>
                  <SettingsSegmentedControl<RelayReasoningEffort | 'default'>
                    ariaLabelledBy={`${id}-reasoning`}
                    value={reasoning}
                    onChange={setReasoning}
                    size="sm"
                    wrap
                    options={[
                      {
                        value: 'default',
                        label: t('relayApi.editor.default', 'Default'),
                        disabled: saving
                      },
                      { value: 'low', label: t('relayApi.editor.low', 'Low'), disabled: saving },
                      {
                        value: 'medium',
                        label: t('relayApi.editor.medium', 'Medium'),
                        disabled: saving
                      },
                      { value: 'high', label: t('relayApi.editor.high', 'High'), disabled: saving },
                      {
                        value: 'xhigh',
                        label: t('relayApi.editor.xhigh', 'Extra high'),
                        disabled: saving
                      }
                    ]}
                  />
                </div>
              </section>
            )}
          </div>
        </div>
        <footer className="shrink-0 border-t border-border bg-background px-4 py-2 @[48rem]/relay-editor:px-5">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-end gap-3">
            {saveError ? (
              <p role="alert" className="mr-auto text-xs text-destructive">
                {t('relayApi.editor.saveFailed', 'Could not save the profile. Try again.')}
              </p>
            ) : null}
            <Button type="button" variant="ghost" disabled={saving} onClick={onClose}>
              {t('relayApi.editor.cancel', 'Cancel')}
            </Button>
            <Button type="submit" disabled={busy}>
              {saving ? (
                <Loader2
                  className="size-4 animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />
              ) : null}
              {t('relayApi.editor.save', 'Save')}
            </Button>
          </div>
        </footer>
      </form>
    </section>
  )
}
