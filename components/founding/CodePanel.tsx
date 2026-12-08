"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ds/Button";
import { LineInput } from "@/components/ds/LineInput";
import { MotionRoot } from "@/components/ds/MotionRoot";
import { GlassPanel } from "@/components/ds/Glass";
import { markFoundingSeen } from "@/components/founding/FoundingNotice";
import { CODE_WORDS, type CodeProblem } from "@/lib/founding";
import { useHydrated } from "@/lib/useHydrated";

// =============================================================================
// /join (Jed, Dec 7): "Founding Announcer", one code field, one button. Nothing
// else on the page. A problem is one plain line under the field and never says
// how many codes exist. The page hands it the action, so the styleguide draws
// the same screen with made-up answers.
// =============================================================================

export type CodeAnswer =
  /** Signed out: the code is saved and sign-in comes next (go there). */
  | { ok: true; used: false; goTo: string }
  /** Signed in: the code is used now. Show the confirmation, then Continue goes on. */
  | { ok: true; used: true; goTo: string }
  | { ok: false; problem: CodeProblem };

export const FOUNDING_LINE = "You're a Founding Announcer. StatCast is free for you, for good.";

export function CodePanel({
  submit,
  go,
  initialCode = "",
  confirmed = false,
  continueTo,
}: {
  submit: (code: string) => Promise<CodeAnswer>;
  /** Moves the browser on (window.location.assign on the page). */
  go: (to: string) => void;
  initialCode?: string;
  /** Show the confirmation straight away (the styleguide). */
  confirmed?: boolean;
  continueTo?: string;
}) {
  const hydrated = useHydrated();
  const [code, setCode] = useState(initialCode);
  const [problem, setProblem] = useState<CodeProblem | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(confirmed ? (continueTo ?? "/home") : null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setProblem(null);
    let answer: CodeAnswer;
    try {
      answer = await submit(code);
    } catch {
      answer = { ok: false, problem: "broken" };
    }
    if (!answer.ok) {
      setProblem(answer.problem);
      setBusy(false);
      return;
    }
    if (answer.used) {
      setDone(answer.goTo);
      setBusy(false);
      return;
    }
    go(answer.goTo);
  }

  return (
    <MotionRoot>
      <main className="flex flex-1 items-center justify-center px-gutter py-section">
        <GlassPanel className="w-full max-w-[520px] px-8 py-14 sm:px-14 sm:py-16">
          {done ? (
            <div role="status" aria-live="polite">
              <h1 className="text-heading font-light">Founding Announcer</h1>
              <p className="mt-4 text-lead text-slate">{FOUNDING_LINE}</p>
              <Button
                className="mt-10 w-full"
                onClick={() => {
                  markFoundingSeen();
                  go(done);
                }}
              >
                Continue
              </Button>
            </div>
          ) : (
            // method="post": a button pressed before the page is ready never puts the code in the address bar.
            <form method="post" onSubmit={onSubmit} noValidate>
              <h1 className="text-heading font-light">Founding Announcer</h1>
              <LineInput
                className="mt-10"
                label="Card code"
                name="code"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                error={problem ? CODE_WORDS[problem] : undefined}
              />
              <Button type="submit" className="mt-10 w-full" disabled={!hydrated || code.trim() === ""} working={busy}>
                Continue
              </Button>
            </form>
          )}
        </GlassPanel>
      </main>
    </MotionRoot>
  );
}
