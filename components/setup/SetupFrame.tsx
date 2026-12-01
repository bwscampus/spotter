import type { ReactNode } from "react";
import { SignOutForm } from "@/components/auth/BrowserData";
import { APP_NAME } from "@/lib/brand";

// =============================================================================
// The frame around every setup step (design: O-Flow): the name, where you are
// in the four steps, and Sign out. No app menu: there is nothing to go to yet.
// =============================================================================

export const SETUP_STEPS = ["about", "template", "try", "done"] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

const NAMES: Record<SetupStep, string> = { about: "ABOUT YOU", template: "TEMPLATE", try: "TRY IT", done: "DONE" };

/** Where a step lives. */
export const stepHref = (step: SetupStep) => `/setup/${step}`;

/** The four steps across the top: done ones ticked, this one highlighted. */
function Progress({ step }: { step: SetupStep }) {
  const at = SETUP_STEPS.indexOf(step);
  return (
    <ol aria-label="Setup progress" className="m-0 mx-auto flex list-none flex-wrap gap-1 p-0">
      {SETUP_STEPS.map((each, index) => {
        const finished = index < at || step === "done";
        const current = index === at && !finished;
        return (
          <li
            key={each}
            aria-current={index === at ? "step" : undefined}
            className={`flex h-9 items-center gap-2 border border-sb-ink px-3.5 font-sb-mono text-[13px] font-semibold ${
              finished ? "bg-sb-ink text-sb-paper" : current ? "bg-sb-highlighter text-sb-ink" : "bg-transparent text-sb-ink"
            }`}
          >
            <span aria-hidden="true" className="grid h-5 w-5 place-items-center border-[1.5px] border-current text-xs">
              {finished ? "✓" : index + 1}
            </span>
            {NAMES[each]}
            {finished && <span className="sr-only"> (done)</span>}
          </li>
        );
      })}
    </ol>
  );
}

export function SetupFrame({ step, fill = false, children }: { step: SetupStep; /** The step fills the window exactly (the board steps). */ fill?: boolean; children: ReactNode }) {
  return (
    <div data-new-look="" className={`sb flex flex-col bg-sb-paper ${fill ? "h-dvh min-h-[640px] overflow-hidden" : "min-h-dvh"}`}>
      <header className="box-border flex min-h-[60px] flex-none flex-wrap items-center gap-x-8 gap-y-2 border-b-[3px] border-sb-ink bg-sb-paper px-[clamp(16px,3vw,32px)] py-2">
        <span className="font-sb-cond text-[22px] leading-none font-bold">{APP_NAME.toUpperCase()}</span>
        <Progress step={step} />
        <SignOutForm>
          <button type="submit" className="inline-flex min-h-11 cursor-pointer items-center border-0 bg-transparent p-0 font-sb-sans text-[15px] font-medium text-sb-ink underline hover:text-sb-stamp">
            Sign out
          </button>
        </SignOutForm>
      </header>
      {children}
    </div>
  );
}

/** "STEP 1 OF 3 · ABOUT YOU", the red line over a step's heading. */
export function StepKicker({ children }: { children: ReactNode }) {
  return <div className="font-sb-mono text-[13px] font-semibold text-sb-stamp">{children}</div>;
}
