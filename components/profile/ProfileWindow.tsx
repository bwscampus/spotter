"use client";

import { Dialog } from "@base-ui/react/dialog";
import { useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ds/Button";
import { ChoicePill } from "@/components/ds/ChoicePill";
import { LineInput } from "@/components/ds/LineInput";
import { ProfileButton } from "@/components/ds/ProfileButton";
import { Switch } from "@/components/ds/Switch";
import { Working } from "@/components/ds/Working";
import { ActivityCharts } from "./ActivityCharts";
import type { Activity } from "@/lib/activity";
import type { DisplayMode } from "@/lib/displayMode";
import { MY_BOARD_PATH, UPLOAD_BOARD_PATH } from "@/lib/nav";
import { NAME_MAX, ROLES, SPORTS, type RoleCode, type SportCode } from "@/lib/onboarding";
import { cn } from "@/lib/utils";
import { OPENING_PROFILE } from "@/lib/waiting";
import { whyNotSaved } from "@/lib/whyNotSaved";

// =============================================================================
// The profile window (SPEC, Top-Right Corner Profile; Jed, Dec 2): the profile
// button opens a centred window, like claude.ai's settings, with the sections
// on the left and the chosen one on the right. Profile edits save themselves;
// Light / Night booth changes the whole app at once; the email switches and
// Subscription are quiet. Data loads when it opens.
// =============================================================================

export const SECTIONS = ["Profile", "Analytics", "Personalization", "Notifications", "Subscription", "Account"] as const;
export type Section = (typeof SECTIONS)[number];

export interface ProfileData {
  name: string;
  email: string;
  sports: SportCode[];
  otherSports: string[];
  roles: RoleCode[];
  mode: DisplayMode;
  reminderEmails: boolean;
  recapEmails: boolean;
  /** "Tips and season news" (Jed, Dec 6). */
  tipsEmails: boolean;
  activity: Activity;
  /** When the data was read, for the charts' periods. */
  now: number;
  /** One of the first 12 accounts (0055). */
  freeForever: boolean;
  /** A Founding Announcer: used a card code (0058). */
  founding: boolean;
  /** What Delete my account takes with it. */
  teams: number;
  games: number;
}

export type AboutYouPatch = Partial<Pick<ProfileData, "name" | "sports" | "otherSports" | "roles">>;

export interface ProfileActions {
  /** Saves part of Profile. False: it didn't save. */
  saveAboutYou: (patch: AboutYouPatch) => Promise<boolean>;
  setMode: (mode: DisplayMode) => Promise<boolean>;
  setEmails: (patch: { reminderEmails?: boolean; recapEmails?: boolean; tipsEmails?: boolean }) => Promise<boolean>;
  signOut: () => void;
  /** Deletes the account and everything with it, then signs out. Resolves false when it didn't. */
  deleteAccount: () => Promise<boolean>;
}

const NOT_SAVED = "That didn't save. Try again in a moment.";

export function ProfileWindow({
  initials,
  data,
  failed = false,
  actions,
  signingOut = false,
  signOutProblem,
  open,
  onOpenChange,
  defaultOpen,
  initialSection = "Profile",
}: {
  initials: string;
  /** Null while it loads. */
  data: ProfileData | null;
  /** The data didn't load. */
  failed?: boolean;
  actions: ProfileActions;
  signingOut?: boolean;
  signOutProblem?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  defaultOpen?: boolean;
  initialSection?: Section;
}) {
  const [section, setSection] = useState<Section>(initialSection);
  const [ownOpen, setOwnOpen] = useState(defaultOpen ?? false);
  const change = (next: boolean) => {
    setOwnOpen(next);
    onOpenChange?.(next);
  };
  // The window opens with the keyboard on the chosen section's own button, so only that one looks picked.
  const current = useRef<HTMLButtonElement>(null);
  return (
    <Dialog.Root open={open ?? ownOpen} onOpenChange={change}>
      <Dialog.Trigger render={<ProfileButton initials={initials} />} />
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-ink/20 transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Dialog.Popup
          initialFocus={current}
          className="frosted-strong fixed top-1/2 left-1/2 z-50 flex h-[min(640px,calc(100vh-4rem))] w-[min(920px,calc(100vw-4rem))] -translate-x-1/2 -translate-y-1/2 overflow-hidden max-md:w-[calc(100vw-2rem)] max-md:flex-col max-md:overflow-y-auto rounded-glass bg-surface/90 text-ink transition-[opacity,scale] duration-200 data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0"
        >
          {/* On a phone the sections sit above their own page, and the whole window scrolls; in a short window the sections scroll. */}
          <nav
            aria-label="Profile sections"
            className="flex w-56 shrink-0 flex-col gap-1 overflow-y-auto border-r border-rule p-5 max-md:w-full max-md:flex-row max-md:flex-wrap max-md:overflow-visible max-md:border-r-0 max-md:border-b max-md:p-4"
          >
            <Dialog.Title className="mb-4 px-3 text-title font-light max-md:mb-1 max-md:w-full">Your profile</Dialog.Title>
            {SECTIONS.map((name) => (
              <button
                key={name}
                ref={name === section ? current : undefined}
                type="button"
                aria-current={name === section ? "page" : undefined}
                onClick={() => setSection(name)}
                className={cn(
                  "min-h-12 shrink-0 rounded-pill px-4 text-left transition-[background-color,color] duration-150",
                  name === section ? "bg-azure/[0.1] text-azure" : "text-ink hover:bg-ink/[0.05]",
                )}
              >
                {name}
              </button>
            ))}
            <div className="mt-auto flex shrink-0 flex-col items-start gap-2 pt-2 max-md:w-full max-md:flex-row max-md:flex-wrap max-md:items-center">
              {signOutProblem ? (
                <p role="alert" className="px-3 text-danger">
                  {signOutProblem}
                </p>
              ) : null}
              <Button variant="glass" onClick={actions.signOut} disabled={signingOut} className="hover:border-danger hover:bg-danger/[0.06] hover:text-danger">
                {signingOut ? "Signing out…" : "Sign out"}
              </Button>
              <Dialog.Close render={<Button variant="quiet" />}>Close</Dialog.Close>
            </div>
          </nav>
          <div className="min-w-0 flex-1 overflow-y-auto p-10 max-md:flex-none max-md:overflow-visible max-md:p-6">
            {failed ? (
              <p role="alert" className="text-danger">
                Your profile didn&rsquo;t load. Close this and try again in a moment.
              </p>
            ) : data === null ? (
              <Working {...OPENING_PROFILE} />
            ) : section === "Profile" ? (
              <ProfileSection data={data} actions={actions} />
            ) : section === "Analytics" ? (
              <ActivityCharts activity={data.activity} now={data.now} />
            ) : section === "Personalization" ? (
              <PersonalizationSection mode={data.mode} setMode={actions.setMode} onLeave={() => change(false)} />
            ) : section === "Notifications" ? (
              <NotificationsSection data={data} setEmails={actions.setEmails} />
            ) : section === "Subscription" ? (
              <Panel title="Subscription">
                {data.founding ? (
                  <>
                    <p className="text-lead">Free for life</p>
                  </>
                ) : (
                  <>
                    <p className="text-lead">Free while we launch.</p>
                    {data.freeForever ? <p className="mt-2 text-slate">Free forever: you&rsquo;re one of our first 12 announcers.</p> : null}
                  </>
                )}
              </Panel>
            ) : (
              <AccountSection data={data} onDelete={actions.deleteAccount} />
            )}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h2 className="text-title font-light">{title}</h2>
      <div className="mt-6">{children}</div>
    </section>
  );
}

/** "Saved." or the problem, said quietly once a change has gone through. */
function useSaveNote() {
  const [note, setNote] = useState<{ ok: boolean; says: string } | null>(null);
  const track = async (save: Promise<boolean>) => {
    const ok = await save;
    setNote({ ok, says: ok ? "Saved." : await whyNotSaved(NOT_SAVED) });
  };
  const line = (
    <p aria-live="polite" className={cn("mt-6 min-h-[1.5em]", note?.ok === false ? "text-danger" : "text-slate")}>
      {note?.says}
    </p>
  );
  return { track, line, clear: () => setNote(null) };
}

/** "Wrestling, track" → ["Wrestling", "track"]; the server cleans it again (lib/onboarding.ts). */
const splitOther = (line: string) =>
  line
    .split(/[,;\n]/)
    .map((part) => part.trim())
    .filter(Boolean);

const toggle = <T,>(list: readonly T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

function ProfileSection({ data, actions }: { data: ProfileData; actions: ProfileActions }) {
  const [name, setName] = useState(data.name);
  const [savedName, setSavedName] = useState(data.name);
  const [sports, setSports] = useState(data.sports);
  const [other, setOther] = useState(data.otherSports.join(", "));
  const [roles, setRoles] = useState(data.roles);
  const { track, line, clear } = useSaveNote();

  const saveName = () => {
    const next = name.trim();
    if (!next || next === savedName) {
      // An empty name goes back to the last one: nothing was saved, so nothing says so.
      if (!next) clear();
      setName(savedName);
      return;
    }
    setSavedName(next);
    void track(actions.saveAboutYou({ name: next }));
  };

  return (
    <Panel title="Profile">
      <div className="max-w-[30rem]">
        <LineInput
          label="Name"
          value={name}
          maxLength={NAME_MAX}
          onChange={(event) => setName(event.target.value)}
          onBlur={saveName}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
        />
        <p className="mt-6 text-slate">Email</p>
        <p className="mt-1 [overflow-wrap:anywhere]">{data.email}</p>
      </div>

      <fieldset className="mt-8">
        <legend className="text-slate">Sports</legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {SPORTS.map((sport) => (
            <ChoicePill
              key={sport.code}
              size="small"
              soon={sport.soon}
              selected={sports.includes(sport.code)}
              onClick={() => {
                const next = toggle(sports, sport.code);
                setSports(next);
                void track(actions.saveAboutYou({ sports: next, otherSports: next.includes("other") ? splitOther(other) : [] }));
              }}
            >
              {sport.label}
            </ChoicePill>
          ))}
        </div>
        {sports.includes("other") ? (
          <LineInput
            label="Which other sports?"
            value={other}
            onChange={(event) => setOther(event.target.value)}
            onBlur={() =>
              void track(
                actions.saveAboutYou({
                  sports,
                  otherSports: other
                    .split(/[,;\n]/)
                    .map((s) => s.trim())
                    .filter(Boolean),
                }),
              )
            }
            className="mt-4 max-w-[30rem]"
          />
        ) : null}
      </fieldset>

      <fieldset className="mt-8">
        <legend className="text-slate">What you call</legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {ROLES.map((role) => (
            <ChoicePill
              key={role.code}
              size="small"
              selected={roles.includes(role.code)}
              onClick={() => {
                const next = toggle(roles, role.code);
                setRoles(next);
                void track(actions.saveAboutYou({ roles: next }));
              }}
            >
              {role.label}
            </ChoicePill>
          ))}
        </div>
      </fieldset>

      {line}
    </Panel>
  );
}

/** `onLeave`: a link to a page closes the window, which would otherwise stay open over it (Jed, Dec 7: "every button should lead to what it says"). */
function PersonalizationSection({ mode, setMode, onLeave }: { mode: DisplayMode; setMode: (mode: DisplayMode) => Promise<boolean>; onLeave: () => void }) {
  // Already on Your boards, a link to the same address would change nothing: load it fresh.
  const leaveTo = (href: string) => (event: MouseEvent) => {
    onLeave();
    if (window.location.pathname !== MY_BOARD_PATH || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    window.location.assign(href);
  };
  const [current, setCurrent] = useState(mode);
  const { track, line } = useSaveNote();
  const pick = (next: DisplayMode) => {
    if (next === current) return;
    setCurrent(next);
    void track(setMode(next));
  };
  return (
    <Panel title="Personalization">
      <p className="text-slate">Display</p>
      <div className="mt-3 flex flex-wrap gap-3">
        <ChoicePill selected={current === "light"} onClick={() => pick("light")}>
          Light
        </ChoicePill>
        <ChoicePill selected={current === "night"} onClick={() => pick("night")}>
          Night booth
        </ChoicePill>
      </div>
      <p className="mt-3 max-w-[34rem] text-slate">Night booth is dimmer and warmer for dark press boxes, and still dark text on a light page.</p>
      {line}

      <p className="mt-6 text-slate">Your boards</p>
      <div className="mt-3 flex flex-wrap items-center gap-4">
        <ButtonLink variant="glass" href={UPLOAD_BOARD_PATH} onClick={leaveTo(UPLOAD_BOARD_PATH)}>
          Upload your own board
        </ButtonLink>
        <ButtonLink variant="quiet" href={MY_BOARD_PATH} onClick={leaveTo(MY_BOARD_PATH)}>
          See your boards
        </ButtonLink>
        <span className="text-slate">A photo or PDF of a board you used before, in your teams&apos; colors.</span>
      </div>
    </Panel>
  );
}

function NotificationsSection({ data, setEmails }: { data: ProfileData; setEmails: ProfileActions["setEmails"] }) {
  const [reminders, setReminders] = useState(data.reminderEmails);
  const [recaps, setRecaps] = useState(data.recapEmails);
  const [tips, setTips] = useState(data.tipsEmails);
  const { track, line } = useSaveNote();
  return (
    <Panel title="Notifications">
      <div className="flex max-w-[30rem] flex-col gap-2">
        <Switch
          label="Game-day reminder emails"
          checked={reminders}
          onChange={(on) => {
            setReminders(on);
            void track(setEmails({ reminderEmails: on }));
          }}
          className="justify-between text-ink"
        />
        <Switch
          label="Recap emails"
          checked={recaps}
          onChange={(on) => {
            setRecaps(on);
            void track(setEmails({ recapEmails: on }));
          }}
          className="justify-between text-ink"
        />
        <Switch
          label="Tips and season news"
          checked={tips}
          onChange={(on) => {
            setTips(on);
            void track(setEmails({ tipsEmails: on }));
          }}
          className="justify-between text-ink"
        />
      </div>
      <p className="mt-4 max-w-[34rem] text-slate">
        Reminders come at 9 AM the day before a scheduled game and about 90 minutes before it starts; the recap comes at 8 AM the next morning. Tips come
        between seasons, one a month at most.
      </p>
      {line}
    </Panel>
  );
}

const count = (n: number, one: string, many: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/**
 * Account (Claude's call, Dec 6; Jed delegated): the email, and Delete my account. Deleting
 * asks once, in place: it says what goes, and the person types DELETE (the old build's design).
 */
function AccountSection({ data, onDelete }: { data: ProfileData; onDelete: () => Promise<boolean> }) {
  const [asking, setAsking] = useState(false);
  const [typed, setTyped] = useState("");
  const [state, setState] = useState<"idle" | "deleting">("idle");
  const [failed, setFailed] = useState<string>();
  const confirmed = typed.trim() === "DELETE";
  const small = !confirmed && typed.trim().toUpperCase() === "DELETE";
  return (
    <Panel title="Account">
      <p className="text-slate">Signed in as</p>
      <p className="text-lead [overflow-wrap:anywhere]">{data.email}</p>
      <div className="mt-10 max-w-[34rem] border-t border-rule pt-6">
        <h3 className="text-lead">Delete my account</h3>
        {!asking ? (
          <>
            <p className="mt-2 text-slate">Deletes your account and everything StatCast keeps with it, at once. It can&rsquo;t be undone.</p>
            <Button variant="glass" className="mt-4 hover:border-danger hover:bg-danger/[0.06] hover:text-danger" onClick={() => setAsking(true)}>
              Delete my account
            </Button>
          </>
        ) : (
          <form
            className="mt-2"
            onSubmit={async (event) => {
              event.preventDefault();
              if (!confirmed || state === "deleting") return;
              setState("deleting");
              setFailed(undefined);
              if (await onDelete().catch(() => false)) return;
              setFailed(`Your account wasn\u2019t deleted. ${await whyNotSaved("Try again in a moment.")}`);
              setState("idle");
            }}
          >
            <p>
              This deletes {count(data.teams, "team", "teams")} with their players, {count(data.games, "game", "games")} with their counts, your settings, and
              your sign-in. Partners in your games lose them too. It can&rsquo;t be undone.
            </p>
            <LineInput
              className="mt-5"
              label="Type DELETE to confirm"
              value={typed}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              onChange={(event) => setTyped(event.target.value)}
              error={failed ?? (small ? "In capital letters: DELETE." : undefined)}
            />
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={!confirmed || state === "deleting"} working={state === "deleting"} className="bg-danger hover:bg-danger/90">
                Delete my account
              </Button>
              <Button
                variant="quiet"
                onClick={() => {
                  setAsking(false);
                  setTyped("");
                  setFailed(undefined);
                  setState("idle");
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}
      </div>
    </Panel>
  );
}
