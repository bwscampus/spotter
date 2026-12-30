"use client";

import { AnimatePresence, motion } from "motion/react";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ds/Button";
import { ChoicePill } from "@/components/ds/ChoicePill";
import { LineInput } from "@/components/ds/LineInput";
import { MotionRoot } from "@/components/ds/MotionRoot";
import { APP_NAME } from "@/lib/brand";
import { NAME_MAX, ROLES, SPORTS, type AboutYou, type RoleCode, type SportCode } from "@/lib/onboarding";
import { presets } from "@/lib/motion/presets";
import { useHydrated } from "@/lib/useHydrated";
import { whyNotSaved } from "@/lib/whyNotSaved";
import { StepLine } from "./StepLine";

export type WelcomeActions = {
  /** Saves what's on screen. "continue" is the main button, "skip" is Not now. ok is false only when it didn't save. */
  save: (answers: AboutYou, how: "continue" | "skip") => Promise<{ ok: boolean }>;
};

const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

/**
 * Onboarding screen 1 (SPEC, User Onboarding): name, sports and the kind of
 * announcing, with Not now. `nameOnly` is the booth partner's version: an
 * invited partner gives only their name (SPEC, Booth Partner Invite).
 */
export function WelcomeForm({ initialName = "", nameOnly = false, actions }: { initialName?: string; nameOnly?: boolean; actions: WelcomeActions }) {
  const [name, setName] = useState(initialName);
  const [sports, setSports] = useState<SportCode[]>([]);
  const [otherSports, setOtherSports] = useState("");
  const [roles, setRoles] = useState<RoleCode[]>([]);
  const [busy, setBusy] = useState<"continue" | "skip" | null>(null);
  const [problem, setProblem] = useState<string | undefined>();
  const soonId = useId();
  const otherPicked = sports.includes("other");
  const hasName = name.trim().length > 0;
  // Before the page is ready a click would post the form the browser's own way, so the buttons wait.
  const hydrated = useHydrated();
  const blocked = busy !== null || !hydrated;

  async function save(how: "continue" | "skip") {
    setBusy(how);
    setProblem(undefined);
    const result = await actions.save({ name, sports, otherSports: otherPicked ? otherSports : "", roles }, how);
    // On success the page moves on, so the buttons stay busy.
    if (!result.ok) {
      setProblem(await whyNotSaved("That didn't save. Try again in a moment."));
      setBusy(null);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (hasName && !blocked) void save("continue");
  }

  return (
    <MotionRoot>
      <form method="post" onSubmit={onSubmit} noValidate className={nameOnly ? "w-full max-w-[440px]" : "w-full max-w-[800px]"}>
        {nameOnly ? null : <StepLine step="about" />}
        <h1 className="text-heading font-light">Welcome to {APP_NAME}</h1>
        <p className="mt-3 text-lead text-slate">
          {nameOnly ? "Your name is all we need." : "Tell us what you call. Then you'll try StatCast with your own voice and make your first board."}
        </p>

        <LineInput
          className="mt-5"
          label="Your name"
          name="name"
          autoComplete="name"
          maxLength={NAME_MAX}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />

        {nameOnly ? null : (
          <>
            <fieldset className="mt-5" aria-describedby={soonId}>
              <legend className="text-slate">Sports you call</legend>
              {/* The sports we have on one row, the coming-soon ones on the next. */}
              {[false, true].map((soon) => (
                <div key={String(soon)} className="mt-3 flex flex-wrap gap-2.5">
                  {SPORTS.filter((sport) => sport.soon === soon).map((sport) => (
                    <ChoicePill
                      key={sport.code}
                      soon={sport.soon}
                      selected={sports.includes(sport.code)}
                      onClick={() => setSports((s) => toggle(s, sport.code))}
                    >
                      {sport.label}
                    </ChoicePill>
                  ))}
                </div>
              ))}
              <p id={soonId} className="mt-3 text-slate">
                Dotted ones are coming soon. Pick them anyway, so we know what to build next.
              </p>
              <AnimatePresence initial={false}>
                {otherPicked ? (
                  <motion.div key="other" variants={presets.rise} initial="hidden" animate="shown" exit="exit">
                    <LineInput
                      className="mt-4"
                      label="Which other sports?"
                      name="otherSports"
                      maxLength={200}
                      value={otherSports}
                      onChange={(e) => setOtherSports(e.target.value)}
                    />
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </fieldset>

            <fieldset className="mt-5">
              <legend className="text-slate">How you call them</legend>
              <div className="mt-3 flex flex-wrap gap-2">
                {ROLES.map((role) => (
                  <ChoicePill key={role.code} size="small" selected={roles.includes(role.code)} onClick={() => setRoles((r) => toggle(r, role.code))}>
                    {role.label}
                  </ChoicePill>
                ))}
              </div>
            </fieldset>
          </>
        )}

        {problem ? (
          <p role="alert" className="mt-8 text-danger">
            {problem}
          </p>
        ) : null}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button type="submit" className="min-w-40" disabled={!hasName || blocked} working={busy === "continue"}>
            Continue
          </Button>
          {nameOnly ? null : (
            <Button variant="quiet" disabled={blocked} working={busy === "skip"} onClick={() => void save("skip")}>
              Not now
            </Button>
          )}
        </div>
      </form>
    </MotionRoot>
  );
}
