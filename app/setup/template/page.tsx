import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/ds/Button";
import { SetupFrame, StepKicker, stepHref } from "@/components/setup/SetupFrame";
import { TemplateStep } from "@/components/setup/TemplateStep";
import { pageUser } from "@/lib/server/pageUser";
import { getAbout, getBoardChoices } from "@/lib/server/repo/account";
import { templateSports } from "@/lib/setup/choices";

export const metadata: Metadata = { title: "Pick your board" };

/**
 * Setup step 2 (design: O-Template). Football and basketball have templates
 * to choose from. An account that picked neither (ice hockey only, or nothing
 * yet) is shown football's, so there is always a board to look at.
 */
export default async function SetupTemplate() {
  const user = await pageUser({ onboarding: "skip" });
  const [about, choices] = await Promise.all([getAbout(user.id), getBoardChoices(user.id)]);
  const sports = templateSports(about.sports);
  const lookupOnly = sports.length === 0 && about.sports.some((sport) => sport === "ice_hockey" || sport === "volleyball" || sport === "baseball");

  if (lookupOnly) {
    return (
      <SetupFrame step="template">
        <main id="main" className="box-border flex-1 px-[clamp(16px,3.4vw,48px)] pt-9 pb-8">
          <StepKicker>STEP 2 OF 3 · TEMPLATE</StepKicker>
          <h1 className="mt-1.5 mb-0 font-sb-cond text-[40px] leading-none font-bold">Your board is the number lookup.</h1>
          <p className="mt-2.5 mb-0 max-w-[620px] text-[17px] leading-normal text-sb-ink-2">
            Ice hockey, volleyball and baseball use one board for now: both teams by number, big blocks. There is nothing to pick. Football and
            basketball have three boards each: if you call those too, go back and add them.
          </p>
          <div className="mt-7 flex items-center gap-[18px]">
            <ButtonLink variant="primary" href={stepHref("try")} className="min-h-12 px-[22px] text-base">
              Continue
            </ButtonLink>
            <Link href={stepHref("about")} className="inline-flex min-h-11 items-center px-1.5 text-base font-medium text-sb-ink underline hover:text-sb-stamp">
              ← Back
            </Link>
          </div>
        </main>
      </SetupFrame>
    );
  }

  return (
    <SetupFrame step="template">
      <TemplateStep
        sports={sports.length > 0 ? sports : ["football"]}
        initial={{ football: choices.footballTemplate ?? "F1", basketball: choices.basketballTemplate ?? "B1" }}
      />
    </SetupFrame>
  );
}
