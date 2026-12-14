import { useRef } from 'react'
import { ChevronLeft } from 'lucide-react'
import * as DialogPrimitive from 'radix-ui/dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogOverlay, DialogPortal } from '@/components/ui/dialog'
import { OverlayFocusScope, useOverlayFocusScope } from '@/components/ui/use-overlay-focus-scope'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { handleOverlayCloseAutoFocus } from '@/lib/overlay-interaction/overlay-focus-ownership'
import { handleImeOverlayEscape } from '@/lib/text-input/ime/ime-overlay-escape'
import logo from '../../../../../../resources/logo.svg'
import type { OnboardingState } from '../../../../../shared/onboarding/onboarding-state-types'
import { OnboardingLanguageLoading } from '../OnboardingLanguageLoading'
import { OnboardingLanguageSwitcher } from '../OnboardingLanguageSwitcher'
import { OnboardingSkipConfirmationDialog } from '../OnboardingSkipConfirmationDialog'
import { useOnboardingLanguageOffer } from '../use-onboarding-language-offer'
import { KvaxAgentSetupStep } from './KvaxAgentSetupStep'
import { KvaxRelayKeySetupStep } from './KvaxRelayKeySetupStep'
import { useKvaxSetupWizard } from './use-kvax-setup-wizard'

type KvaxSetupWizardProps = {
  onboarding: OnboardingState
  onOnboardingChange: (state: OnboardingState) => void
}

export function KvaxSetupWizard({
  onboarding,
  onOnboardingChange
}: KvaxSetupWizardProps): React.JSX.Element {
  const t = useTranslate()
  const wizard = useKvaxSetupWizard(onboarding, onOnboardingChange)
  const { headingRef } = wizard
  const languageOffer = useOnboardingLanguageOffer(onboarding.lastCompletedStep)
  const { ref: dialogRef, scope: dialogScope } = useOverlayFocusScope()
  const openerRef = useRef<HTMLElement | null>(null)
  const steps = [
    { id: 'agents', title: t('kvaxSetup.steps.agents.title', 'Detect & install CLI agents') },
    { id: 'relay', title: t('kvaxSetup.steps.relay.title', 'Configure your ai.kvax.top API key') }
  ] as const

  if (wizard.settings === null) {
    return <OnboardingLanguageLoading />
  }

  return (
    <Dialog open>
      <DialogPortal>
        <DialogOverlay
          data-onboarding-overlay
          onPointerDown={(event) => {
            if (event.button === 0 && event.target === event.currentTarget) {
              wizard.requestSkipConfirmation()
            }
          }}
        />
        <DialogPrimitive.Content
          ref={dialogRef}
          data-slot="dialog-content"
          data-onboarding-modal
          className="fixed inset-x-4 top-1/2 z-50 mx-auto flex max-h-[calc(100dvh-2rem)] max-w-3xl -translate-y-1/2 flex-col overflow-hidden rounded-xl border border-border bg-card text-foreground shadow-floating outline-none"
          onOpenAutoFocus={(event) => {
            const activeElement = document.activeElement
            openerRef.current = activeElement instanceof HTMLElement ? activeElement : null
            event.preventDefault()
            headingRef.current?.focus({ preventScroll: true })
          }}
          onCloseAutoFocus={(event) =>
            handleOverlayCloseAutoFocus(event, (close) => {
              const opener = openerRef.current
              if (opener?.isConnected) {
                close.preventDefault()
                opener.focus({ preventScroll: true })
              }
            })
          }
          onPointerDownOutside={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => {
            handleImeOverlayEscape(event, (escape) => {
              escape.preventDefault()
              wizard.requestSkipConfirmation()
            })
          }}
        >
          <div className="shrink-0 space-y-4 px-4 pt-4 pb-3 sm:px-6 sm:pt-5">
            <header className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3 text-base font-semibold">
                <img
                  src={logo}
                  alt=""
                  aria-hidden="true"
                  className="h-7 w-auto shrink-0 invert dark:invert-0"
                />
                <span>{t('kvaxSetup.brand', 'Axiom')}</span>
              </div>
              <OverlayFocusScope value={dialogScope}>
                <OnboardingLanguageSwitcher
                  offer={languageOffer}
                  open={wizard.languagePickerOpen}
                  onOpenChange={wizard.setLanguagePickerOpen}
                  muted={false}
                />
              </OverlayFocusScope>
            </header>
            <div className="flex items-center gap-2">
              {steps.map((stepItem, index) => (
                <button
                  key={stepItem.id}
                  type="button"
                  className={cn(
                    'relative h-1 rounded-full outline-none before:absolute before:-inset-y-2 before:-inset-x-1 focus-visible:ring-2 focus-visible:ring-ring',
                    index === wizard.step
                      ? 'w-10 bg-foreground'
                      : index < wizard.step
                        ? 'w-6 bg-muted-foreground/70'
                        : 'w-6 bg-muted-foreground/25'
                  )}
                  aria-label={stepItem.title}
                  aria-current={index === wizard.step ? 'step' : undefined}
                  disabled={wizard.busy || (index > wizard.step && wizard.isDetecting)}
                  onClick={() => {
                    if (index < wizard.step) {
                      wizard.setStep(0)
                    } else if (index > wizard.step) {
                      void wizard.handleNextFromAgentStep()
                    }
                  }}
                />
              ))}
              <span className="ml-3 text-xs font-medium text-muted-foreground">
                {t('kvaxSetup.steps.progress', '{{current}} of {{total}}', {
                  current: wizard.step + 1,
                  total: steps.length
                })}
              </span>
            </div>
            <div className="space-y-1">
              {wizard.step === 0 ? (
                <p className="text-2xs font-semibold uppercase text-muted-foreground">
                  {t('kvaxSetup.steps.agents.welcome', 'Welcome to Axiom')}
                </p>
              ) : null}
              <DialogPrimitive.Title asChild>
                <h1
                  ref={headingRef}
                  tabIndex={-1}
                  className="text-2xl font-semibold text-foreground outline-none"
                >
                  {steps[wizard.step].title}
                </h1>
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="text-sm text-muted-foreground">
                {wizard.step === 0
                  ? t(
                      'kvaxSetup.steps.agents.description',
                      'Check which coding agents are installed on this machine, install any you need, and pick your default.'
                    )
                  : t(
                      'kvaxSetup.steps.relay.description',
                      'Add an API key for your selected agent. You can manage other agents and profiles later.'
                    )}
              </DialogPrimitive.Description>
            </div>
          </div>

          <div
            key={wizard.step}
            className="scrollbar-sleek min-h-0 overflow-y-auto px-4 py-1 sm:px-6"
          >
            {wizard.step === 0 ? (
              <KvaxAgentSetupStep
                detectedSet={wizard.detectedSet}
                isDetecting={wizard.isDetecting}
                selectedAgent={wizard.selectedAgent}
                onSelectAgent={wizard.setAgentChoice}
                agentSurface={wizard.agentSurface}
                onAgentSurfaceChange={wizard.setSurfaceChoice}
                onRedetect={wizard.redetect}
              />
            ) : (
              <KvaxRelayKeySetupStep
                apiKeyDraft={wizard.apiKeyDraft}
                onApiKeyDraftChange={wizard.setApiKeyDraft}
                labelDraft={wizard.labelDraft}
                onLabelDraftChange={wizard.setLabelDraft}
                savingKey={wizard.savingKey}
                onSaveKey={wizard.handleSaveKey}
                connectionTest={wizard.connectionTest}
                channel={wizard.relayChannel}
                relayState={wizard.relayState}
                relayLoading={wizard.relayLoading}
                onOpenFullKeySettings={wizard.handleOpenFullKeySettings}
              />
            )}
          </div>

          <footer className="mt-3 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 sm:px-6">
            <Button
              type="button"
              variant="ghost-muted"
              size="sm"
              disabled={wizard.busy}
              onClick={wizard.requestSkipConfirmation}
            >
              {t('kvaxSetup.actions.later', 'Set up later')}
            </Button>
            <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
              {wizard.step === 1 ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={wizard.busy}
                  onClick={() => wizard.setStep(0)}
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                  {t('kvaxSetup.actions.back', 'Back')}
                </Button>
              ) : null}
              <Button
                type="button"
                variant="default"
                size="sm"
                disabled={wizard.busy || (wizard.step === 0 && wizard.isDetecting)}
                onClick={() =>
                  void (wizard.step === 0
                    ? wizard.handleNextFromAgentStep()
                    : wizard.handleFinish())
                }
              >
                {wizard.step === 0
                  ? t('kvaxSetup.actions.continue', 'Continue')
                  : t('kvaxSetup.actions.finish', 'Finish setup')}
              </Button>
            </div>
          </footer>
          <OverlayFocusScope value={dialogScope}>
            <OnboardingSkipConfirmationDialog
              open={wizard.skipConfirmOpen}
              onOpenChange={wizard.setSkipConfirmOpen}
              onSkip={wizard.handleConfirmSkip}
            />
          </OverlayFocusScope>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  )
}
