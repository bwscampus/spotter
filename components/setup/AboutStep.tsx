"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ds/Button";
import { aboutSavedProps } from "@/components/onboarding/AboutYou";
import { track } from "@/lib/analytics/track";
import { api } from "@/lib/apiClient";
import { ANNOUNCER_ROLES, cleanOtherSport, MAX_OTHER_SPORT_CHARS, type AnnouncerRole } from "@/lib/onboarding/about";
import type { Sport } from "@/lib/rosters/types";
import { MAX_DISPLAY_NAME, SEAT_LABELS, seatNote, SETUP_SPORT_LABELS, SETUP_SPORTS, SOON_SPORTS, SPORT_BOARDS, type SetupSport } from "@/lib/setup/choices";
import { StepKicker, stepHref } from "./SetupFrame";

// =============================================================================
// Setup step 1, "What do you call?" (design: O-About, O-About-Error): a name,
// the sports called, and the seat. At least one of the five sports is needed
// to go on; "Skip for now" goes on with nothing said. The answers are checked
// when Continue is pressed, never on every tap.
// =============================================================================

const LEGEND = "mb-2.5 block p-0 font-sb-cond text-[19px] font-bold";
const QUIET = "font-sb-sans text-[15px] font-normal text-sb-ink-3";
const CHIP =
  "inline-flex min-h-[46px] cursor-pointer items-center gap-2.5 border border-sb-ink bg-white py-0 pr-4 pl-3 font-sb-sans text-base leading-none font-medium text-sb-ink " +
  "transition-[background-color,color] duration-150 ease-out hover:bg-sb-paper-2 aria-pressed:bg-sb-ink aria-pressed:text-sb-paper";
const SOON_CHIP =
  "inline-flex min-h-[46px] cursor-pointer items-center border border-dashed border-sb-ink bg-white px-3.5 font-sb-sans text-base leading-none font-medium text-sb-ink-2 " +
  "hover:bg-sb-paper-2 aria-pressed:border-solid aria-pressed:border-sb-stamp aria-pressed:bg-sb-stamp-fill aria-pressed:text-sb-stamp-dark";

/** A chip that is on or off, with a box that shows a tick when it is on. */
function Chip({ on, onToggle, children }: { on: boolean; onToggle: () => void; children: string }) {
  return (
    <button type="button" aria-pressed={on} onClick={onToggle} className={CHIP}>
      <span aria-hidden="true" className="grid h-[18px] w-[18px] place-items-center border-2 border-current">
        {on && (
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="square">
            <path d="M4 13l5 5L20 6" />
          </svg>
        )}
      </span>
      {children}
    </button>
  );
}

const toggle = <T,>(list: readonly T[], value: T): T[] => (list.includes(value) ? list.filter((each) => each !== value) : [...list, value]);

export interface AboutStart {
  name: string;
  /** True when the name came from the sign-in, not from the announcer. */
  nameFromAccount: boolean;
  sports: Sport[];
  otherSports: string[];
  roles: AnnouncerRole[];
}

export function AboutStep({ initial }: { initial: AboutStart }) {
  const router = useRouter();
  const [sports, setSports] = useState<Sport[]>(initial.sports.filter((sport) => sport !== "other"));
  const [roles, setRoles] = useState<AnnouncerRole[]>(initial.roles);
  const [sportError, setSportError] = useState(false);
  const [trouble, setTrouble] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const error = useRef<HTMLParagraphElement>(null);

  // The error only exists once Continue was pressed with no sport, so the keyboard moves to it after it is drawn.
  useEffect(() => {
    if (sportError) error.current?.focus();
  }, [sportError]);

  const picked = SETUP_SPORTS.filter((sport) => sports.includes(sport));

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (picked.length === 0) {
      setSportError(true);
      return;
    }
    const form = new FormData(event.currentTarget);
    const other = cleanOtherSport(String(form.get("other") ?? ""));
    // The box shows one. Any others the account typed before (in Settings) are kept as they were.
    const others = [...(other ? [other] : []), ...initial.otherSports.slice(1)];
    setBusy(true);
    setTrouble(null);
    // One after the other: the name first, then the answers, which is the save that marks setup as started.
    const profile = await api("PATCH", "/api/me/profile", { display_name: String(form.get("name") ?? "").trim() });
    const about = profile.ok ? await api("PATCH", "/api/me", { sports, roles, other_sports: others }) : profile;
    if (!about.ok || !profile.ok) {
      setBusy(false);
      const failed = about.ok ? profile : about;
      setTrouble(failed.status === 0 ? "That didn't save. Check your connection and try again." : "That didn't save. Try again.");
      return;
    }
    // Counts and yes or no per seat, never the words typed.
    track("onboarding.about_saved", aboutSavedProps(sports, roles, others));
    router.push(stepHref("template"));
  }

  async function skip() {
    if (busy) return;
    setBusy(true);
    const skipped = await api("PATCH", "/api/me", { skip: true });
    if (!skipped.ok) {
      setBusy(false);
      setTrouble("That didn't go through. Try again.");
      return;
    }
    track("onboarding.about_skipped", {});
    router.push(stepHref("template"));
  }

  return (
    <main id="main" className="box-border flex min-h-0 flex-1 flex-wrap gap-12 overflow-auto px-[clamp(16px,3.4vw,48px)] pt-9">
      <form onSubmit={save} noValidate className="flex min-w-0 flex-[1.5_1_min(520px,100%)] flex-col">
        <StepKicker>STEP 1 OF 3 · ABOUT YOU</StepKicker>
        <h1 className="mt-1.5 mb-0 font-sb-cond text-[44px] leading-none font-bold">What do you call?</h1>
        <p className="mt-2.5 mb-0 text-[17px] leading-normal text-sb-ink-2">
          We use this to pick your board templates and what each player box shows. Change it any time in Settings.
        </p>

        <div className="mt-[26px] flex flex-col gap-6">
          <div>
            <label htmlFor="setup-name" className={LEGEND}>
              What should we call you?
            </label>
            <input
              id="setup-name"
              name="name"
              type="text"
              autoComplete="given-name"
              maxLength={MAX_DISPLAY_NAME}
              defaultValue={initial.name}
              aria-describedby={initial.nameFromAccount ? "setup-name-hint" : undefined}
              className="box-border block h-12 w-full max-w-[420px] border-2 border-sb-ink bg-white px-3 font-sb-sans text-[17px] text-sb-ink"
            />
            {initial.nameFromAccount && (
              <p id="setup-name-hint" className="mt-1.5 mb-0 text-sm text-sb-ink-3">
                From your Google account.
              </p>
            )}
          </div>

          <fieldset className="m-0 border-0 p-0" aria-describedby={sportError ? "setup-sport-error" : undefined}>
            <legend className={LEGEND}>
              Sports you call <span className={QUIET}>· pick all that apply</span>
            </legend>
            <div className="flex flex-wrap gap-2">
              {SETUP_SPORTS.map((sport) => (
                <Chip
                  key={sport}
                  on={sports.includes(sport)}
                  onToggle={() => {
                    setSports(toggle(sports, sport));
                    setSportError(false);
                  }}
                >
                  {SETUP_SPORT_LABELS[sport]}
                </Chip>
              ))}
            </div>
            {sportError && (
              <p id="setup-sport-error" ref={error} tabIndex={-1} role="alert" className="mt-2 mb-0 text-[15px] font-semibold text-sb-stamp">
                Pick at least one sport so we can set up your board.
              </p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="mr-1 font-sb-mono text-xs font-semibold text-sb-ink-3">COMING SOON · TAP THE ONES YOU&apos;D USE</span>
              {SOON_SPORTS.map((sport) => (
                <button key={sport} type="button" aria-pressed={sports.includes(sport)} onClick={() => setSports(toggle(sports, sport))} className={SOON_CHIP}>
                  {SETUP_SPORT_LABELS[sport]}
                </button>
              ))}
            </div>
            <div className="mt-3">
              <label htmlFor="setup-other" className="mb-1.5 block text-sm font-semibold">
                Another sport? <span className="font-normal text-sb-ink-3">Optional. It tells us what to build next.</span>
              </label>
              <input
                id="setup-other"
                name="other"
                type="text"
                maxLength={MAX_OTHER_SPORT_CHARS}
                defaultValue={initial.otherSports[0] ?? ""}
                className="box-border block h-11 w-full max-w-[420px] border-2 border-sb-ink bg-white px-3 font-sb-sans text-base text-sb-ink"
              />
            </div>
          </fieldset>

          <fieldset className="m-0 border-0 p-0">
            <legend className={LEGEND}>
              Your seat <span className={QUIET}>· pick all that apply</span>
            </legend>
            <div className="flex flex-wrap gap-2">
              {ANNOUNCER_ROLES.map((role) => (
                <Chip key={role} on={roles.includes(role)} onToggle={() => setRoles(toggle(roles, role))}>
                  {SEAT_LABELS[role]}
                </Chip>
              ))}
            </div>
          </fieldset>
        </div>

        {trouble && (
          <p role="alert" className="mt-5 mb-0 border-2 border-sb-stamp bg-sb-stamp-fill px-3.5 py-3 text-[15px] font-semibold">
            {trouble}
          </p>
        )}
        <div className="mt-8 flex flex-wrap items-center gap-[18px] border-t border-sb-ink pt-[22px] pb-7">
          <Button type="submit" variant="primary" disabled={busy} className="min-h-12 px-[22px] text-base">
            {busy ? "Saving…" : "Continue"}
          </Button>
          <Button variant="text" disabled={busy} onClick={() => void skip()} className="text-base">
            Skip for now
          </Button>
        </div>
      </form>

      <aside aria-label="Your setup" className="mb-7 min-w-0 flex-[1_1_min(320px,100%)] self-start border-2 border-sb-ink bg-white">
        <div className="bg-sb-ink px-3.5 py-[9px] font-sb-cond text-[15px] font-bold tracking-[.08em] text-sb-paper">YOUR SETUP</div>
        {picked.length === 0 && <p className="m-0 p-3.5 text-base leading-normal text-sb-ink-3">Pick a sport to see which boards you&apos;ll get.</p>}
        {picked.map((sport: SetupSport) => (
          <div key={sport} className="border-b border-sb-rule px-3.5 py-3">
            <div className="font-sb-cond text-[17px] font-bold">{SETUP_SPORT_LABELS[sport].toUpperCase()}</div>
            <div className="mt-[3px] text-[15px] leading-normal text-sb-ink-2">{SPORT_BOARDS[sport]}</div>
          </div>
        ))}
        <div className="px-3.5 py-3">
          <div className="font-sb-mono text-xs font-semibold text-sb-ink-3">PLAYER BOXES</div>
          <div className="mt-1 text-[15px] leading-normal">{seatNote(roles)}</div>
        </div>
      </aside>
    </main>
  );
}
