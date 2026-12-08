/** The four onboarding steps, in order (Jed, Dec 7: each screen says where you are). */
const STEPS = { about: "About you", heard: "How you heard", practice: "Try it", roster: "Your first team" } as const;

export type OnboardingStep = keyof typeof STEPS;

/** "Step 3 of 4: Try it", above a screen's heading. */
export function StepLine({ step }: { step: OnboardingStep }) {
  const keys = Object.keys(STEPS) as OnboardingStep[];
  return (
    <p className="text-lead font-medium text-azure">
      Step {keys.indexOf(step) + 1} of {keys.length}: {STEPS[step]}
    </p>
  );
}
