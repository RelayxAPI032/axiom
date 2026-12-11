import type { OnboardingState } from '../../../../shared/onboarding/onboarding-state-types'
import { KvaxSetupWizard } from './kvax-setup/KvaxSetupWizard'

type OnboardingFlowProps = {
  onboarding: OnboardingState
  onOnboardingChange: (state: OnboardingState) => void
}

export default function OnboardingFlow({
  onboarding,
  onOnboardingChange
}: OnboardingFlowProps): React.JSX.Element {
  return <KvaxSetupWizard onboarding={onboarding} onOnboardingChange={onOnboardingChange} />
}
