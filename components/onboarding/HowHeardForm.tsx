"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ds/Button";
import { ChoicePill } from "@/components/ds/ChoicePill";
import { LineInput } from "@/components/ds/LineInput";
import { MotionRoot } from "@/components/ds/MotionRoot";
import { APP_NAME } from "@/lib/brand";
import { HEARD, HEARD_WHICH_MAX, type HeardCode, type HowHeard } from "@/lib/onboarding";
import { presets } from "@/lib/motion/presets";
import { useHydrated } from "@/lib/useHydrated";
import { whyNotSaved } from "@/lib/whyNotSaved";
import { StepLine } from "./StepLine";

export type HowHeardActions = {
  /** Saves the answer. "pick" is a one-tap choice, "continue" the button under a follow-up, "skip" is Not now. ok is false only when it didn't save. */
  save: (answer: HowHeard, how: "pick" | "continue" | "skip") => Promise<{ ok: boolean }>;
};

/**
 * Onboarding screen 2 (SPEC, User Onboarding): how they heard about us. A
 * choice with no follow-up moves on in one tap. The others open a line to
 * type which one (Jed, Dec 2), with Continue beside it. Not now keeps the
 * pick, if there is one, and leaves "which" blank (Jed, Dec 2).
 */
export function HowHeardForm({ actions }: { actions: HowHeardActions }) {
  const [heard, setHeard] = useState<HeardCode | null>(null);
  const [which, setWhich] = useState("");
  const [busy, setBusy] = useState<"pick" | "continue" | "skip" | null>(null);
  const [problem, setProblem] = useState<string | undefined>();
  // Before the page is ready a click would post the form the browser's own way, so the buttons wait.
  const hydrated = useHydrated();
  const blocked = busy !== null || !hydrated;
  const picked = HEARD.find((h) => h.code === heard);

  async function save(answer: HowHeard, how: "pick" | "continue" | "skip") {
    setBusy(how);
    setProblem(undefined);
    const result = await actions.save(answer, how);
    // On success the page moves on, so everything stays busy.
    if (!result.ok) {
      setProblem(await whyNotSaved("That didn't save. Try again in a moment."));
      setBusy(null);
    }
  }

  function choose(code: HeardCode) {
    if (blocked) return;
    const option = HEARD.find((h) => h.code === code);
    if (!option?.ask) {
      setHeard(code);
      void save({ heard: code, which: "" }, "pick");
      return;
    }
    // A second tap on the open one closes it; a different one swaps the line.
    setWhich("");
    setHeard((h) => (h === code ? null : code));
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (picked?.ask && !blocked) void save({ heard: picked.code, which }, "continue");
  }

  return (
    <MotionRoot>
      <form method="post" onSubmit={onSubmit} noValidate className="w-full max-w-[840px]">
        <StepLine step="heard" />
        <h1 className="text-heading font-light">How did you hear about {APP_NAME}?</h1>
        <p className="mt-3 text-lead text-slate">One quick question. Next, you&apos;ll say a player&apos;s name and watch the tile open.</p>

        <div role="group" aria-label={`How you heard about ${APP_NAME}`} className="mt-8 flex flex-wrap gap-2.5">
          {HEARD.map((option) => (
            <ChoicePill
              key={option.code}
              selected={heard === option.code}
              aria-expanded={option.ask ? heard === option.code : undefined}
              onClick={() => choose(option.code)}
            >
              {option.label}
            </ChoicePill>
          ))}
        </div>

        <AnimatePresence initial={false} mode="wait">
          {picked?.ask ? (
            <motion.div key={picked.code} variants={presets.rise} initial="hidden" animate="shown" exit="exit" className="mt-8 flex items-end gap-4">
              <LineInput
                className="max-w-[440px] flex-1"
                label={picked.ask}
                name="which"
                autoFocus
                autoComplete="off"
                maxLength={HEARD_WHICH_MAX}
                value={which}
                onChange={(e) => setWhich(e.target.value)}
              />
              <Button type="submit" className="min-w-40" disabled={blocked} working={busy === "continue"}>
                Continue
              </Button>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {problem ? (
          <p role="alert" className="mt-8 text-danger">
            {problem}
          </p>
        ) : null}

        <div className="mt-10">
          <Button variant="quiet" disabled={blocked} working={busy === "skip"} onClick={() => void save({ heard, which: "" }, "skip")}>
            Not now
          </Button>
        </div>
      </form>
    </MotionRoot>
  );
}
