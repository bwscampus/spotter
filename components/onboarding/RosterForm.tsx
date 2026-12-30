"use client";

import { sendFeedback } from "@/app/actions/feedback";
import { OneQuestion } from "@/components/feedback/OneQuestion";
import { TriangleAlert } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { BoardPreview } from "@/components/board/BoardPreview";
import { UploadRow } from "@/components/ds/Boxes";
import { Button } from "@/components/ds/Button";
import { ColorLine } from "@/components/ds/ColorLine";
import { ChoicePill } from "@/components/ds/ChoicePill";
import { LineInput } from "@/components/ds/LineInput";
import { MotionRoot } from "@/components/ds/MotionRoot";
import { Working } from "@/components/ds/Working";
import { WorthALook } from "@/components/ds/WorthALook";
import { cleanTeamName, MASCOT_MAX, TEAM_NAME_MAX, type FirstBoard, type TeamDraft } from "@/lib/firstBoard";
import { presets, transitions } from "@/lib/motion/presets";
import { SPORTS, type SportCode } from "@/lib/onboarding";
import { useHydrated } from "@/lib/useHydrated";
import { isOnlyLink, ONLY_A_LINK } from "@/lib/uploadWhy";
import { MAKING_TEAM, reading as readingWait, whatsGiven, type Given } from "@/lib/waiting";
import { whyNotSaved } from "@/lib/whyNotSaved";
import { StatsOffer } from "./StatsOffer";
import { StepLine } from "./StepLine";

/** A team in what was read. */
export type FoundTeam = {
  /** Its name, and what tells it from another with the same one. */
  label: string;
  /** "stats": there was no roster, so its players are the ones its stats name. */
  from: "roster" | "stats";
  /** "#4 Corwin Ellsworth", in order. */
  players: string[];
  draft: TeamDraft;
};

export type RosterActions = {
  /** Reads the files (or pasted text) and says which teams are in them. Nothing is saved yet. */
  read: (upload: {
    files: File[];
    text: string | null;
    signal: AbortSignal;
  }) => Promise<{ ok: true; teams: FoundTeam[] } | { ok: false; message: string; again?: boolean }>;
  /** Makes one of those teams, with what the person filled in, and returns its first board. */
  build: (
    team: {
      name: string;
      mascot: string;
      sport: SportCode;
      season: string;
      color: string | null;
    },
    which: number,
  ) => Promise<{ ok: true; board: FirstBoard } | { ok: false; message: string }>;
  /** Yes ("home"), Something's off ("fix") or Not now ("skip"). ok is false only when it didn't save. */
  finish: (how: "home" | "fix" | "skip") => Promise<{ ok: boolean }>;
};

export type RosterView =
  | { kind: "drop" }
  | { kind: "reading"; step: "read"; given: Given }
  | { kind: "reading"; step: "build" }
  /** Two teams in one upload: which one first. */
  | { kind: "pick" }
  /** Only stats: whether to start the team from the players they name. */
  | { kind: "stats"; which: number }
  | { kind: "ask"; draft: TeamDraft; which?: number }
  | { kind: "board"; board: FirstBoard }
  /** On Teams and Create Game: saved, with something to check or another team to add. */
  | { kind: "added"; board: FirstBoard }
  /** `again`: what to do over, when what was dropped or read is still good. */
  | { kind: "failed"; message: string; again?: () => void };

const SPORT_LABEL = Object.fromEntries(SPORTS.map((sport) => [sport.code, sport.label])) as Record<SportCode, string>;
const PRIVACY = "Your files are read to build your board, then deleted.";
const NOT_SAVED = "That didn't save. Try again in a moment.";

/**
 * Onboarding screen 3 (SPEC, User Onboarding; Jed, Dec 1): drop a roster and
 * the first board builds itself. Asks for the team's name, mascot or sport
 * only when the file doesn't say, and its color, which can wait (Jed, Dec 29). `initial` lets the mockup open on any view.
 *
 * `inTeams`: the same upload on the Teams tab before there's a team (Jed,
 * Dec 1). Under the page's own heading, with no Not now, and no "Looks
 * right?": once the team is made, `finish("home")` shows it in the list.
 *
 * `onCancel`: the same, opened by Teams' Add a team once there are teams
 * (Jed, Dec 2): no "No teams yet" line, and a Cancel under the drop box.
 *
 * `intro`: the line over that upload, in place of "No teams yet": Create Game's
 * "Add the other team to start" (Jed, Dec 30).
 */
export function RosterForm({
  actions,
  initial = { kind: "drop" },
  initialTeams = [],
  inTeams = false,
  onCancel,
  intro = onCancel ? null : "No teams yet. Drop a roster and the team is made for you.",
}: {
  actions: RosterActions;
  initial?: RosterView;
  initialTeams?: FoundTeam[];
  inTeams?: boolean;
  onCancel?: () => void;
  intro?: string | null;
}) {
  const [view, setView] = useState<RosterView>(initial);
  /** The teams in the last upload, and which of them are made. */
  const [found, setFound] = useState<FoundTeam[]>(initialTeams);
  const [made, setMade] = useState<number[]>([]);
  /** A team was saved since the form opened, from this upload or one before it: leaving shows it, and never as a Cancel. */
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState<"home" | "fix" | "skip" | null>(null);
  const [problem, setProblem] = useState<string | undefined>();
  const reading = useRef<AbortController | null>(null);
  const hydrated = useHydrated();
  const waiting = view.kind === "drop" || view.kind === "failed";
  useEffect(() => () => reading.current?.abort(), []);

  /** `asked`: the person has seen what the file left out. The color can stay out; the rest can't. */
  async function build(draft: TeamDraft, which: number, asked = false) {
    if (!draft.name || !draft.mascot || !draft.sport || (!draft.color && !asked)) {
      setView({ kind: "ask", draft, which });
      return;
    }
    setView({ kind: "reading", step: "build" });
    const built = await actions.build({ name: draft.name, mascot: draft.mascot, sport: draft.sport, season: draft.season, color: draft.color }, which);
    if (!built.ok) {
      // What was read is still here, so a save that failed isn't a file to find and read again.
      setView({ kind: "failed", message: built.message, again: () => void build(draft, which, asked) });
      return;
    }
    const now = [...made, which];
    setMade(now);
    setSaved(true);
    if (!inTeams) setView({ kind: "board", board: built.board });
    else if (built.board.notes.length > 0 || now.length < found.length) setView({ kind: "added", board: built.board });
    // Stays on "Building your board" until the list shows the new team.
    else if (!(await actions.finish("home")).ok) setView({ kind: "failed", message: await whyNotSaved(NOT_SAVED) });
  }

  /** One of the upload's teams, once it's the one: stats alone ask first. */
  function start(which: number, teams = found) {
    if (teams[which].from === "stats") setView({ kind: "stats", which });
    else void build(teams[which].draft, which);
  }

  async function upload(files: File[], text: string | null) {
    if (text !== null && isOnlyLink(text)) {
      setView({ kind: "failed", message: ONLY_A_LINK });
      return;
    }
    const mine = new AbortController();
    reading.current = mine;
    setView({ kind: "reading", step: "read", given: whatsGiven(files) });
    const read = await actions.read({ files, text, signal: mine.signal });
    // Cancelled, or the page moved on: whatever came back isn't wanted.
    if (mine.signal.aborted) return;
    if (!read.ok) {
      setView({ kind: "failed", message: read.message, again: read.again ? () => void upload(files, text) : undefined });
      return;
    }
    setFound(read.teams);
    setMade([]);
    if (read.teams.length > 1) setView({ kind: "pick" });
    else start(0, read.teams);
  }

  function stopReading() {
    reading.current?.abort();
    setView({ kind: "drop" });
  }

  // A roster pasted anywhere on the screen counts as an upload.
  useEffect(() => {
    if (!waiting || !hydrated) return;
    const onPaste = (event: ClipboardEvent) => {
      if (event.target instanceof HTMLInputElement) return;
      const files = [...(event.clipboardData?.files ?? [])];
      const text = event.clipboardData?.getData("text/plain")?.trim() ?? "";
      if (files.length === 0 && text === "") return;
      event.preventDefault();
      void upload(files, files.length === 0 ? text : null);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  async function finish(how: "home" | "fix" | "skip") {
    setBusy(how);
    setProblem(undefined);
    const result = await actions.finish(how);
    // On success the page moves on, so everything stays busy.
    if (!result.ok) {
      setProblem(await whyNotSaved(NOT_SAVED));
      setBusy(null);
    }
  }

  /** The upload's teams still to add, after the first. */
  const others = found.flatMap((team, which) => (made.includes(which) ? [] : [{ ...team, which }]));
  const addOthers =
    others.length > 0 && made.length > 0 ? (
      <div>
        <p className="text-lead">{others.length === 1 ? `${others[0].label} is in there too.` : "There are more teams in there."}</p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {others.map((team) => (
            <Button key={team.which} variant="glass" onClick={() => start(team.which)}>
              {others.length === 1 ? "Add that team too" : `Add ${team.label}`}
            </Button>
          ))}
        </div>
      </div>
    ) : null;

  /** Every step of onboarding can wait (SPEC). A team already saved stays. */
  const notNow = inTeams ? null : (
    <Button variant="quiet" disabled={busy !== null || !hydrated} working={busy === "skip"} onClick={() => void finish(saved ? "home" : "skip")}>
      Not now
    </Button>
  );
  const notFinished = problem ? (
    <p role="alert" className="mt-4 text-danger">
      {problem}
    </p>
  ) : null;

  if (view.kind === "board") return <Board board={view.board} more={addOthers} busy={busy} problem={problem} onFinish={finish} />;

  const panel = (
    <AnimatePresence mode="wait" initial={false}>
      {view.kind === "reading" ? (
        <motion.div key="reading" variants={presets.fade} initial="hidden" animate="shown" exit="exit">
          <Working key={view.step} {...(view.step === "read" ? readingWait(view.given, "Reading your roster") : MAKING_TEAM)} />
          {view.step === "read" ? (
            <Button variant="quiet" className="mt-4 -ml-3" onClick={stopReading}>
              Cancel
            </Button>
          ) : null}
        </motion.div>
      ) : view.kind === "pick" ? (
        <motion.div key="pick" variants={presets.rise} initial="hidden" animate="shown" exit="exit" role="group" aria-labelledby="which-team">
          <p id="which-team" className="text-title">
            {found.length === 2 ? "There are two teams in there" : `There are ${found.length} teams in there`}
          </p>
          <p className="mt-2 text-slate">Which one first? You can add {found.length === 2 ? "the other one" : "the others"} right after.</p>
          <ul className="mt-5 flex flex-col items-start gap-3">
            {found.map((team, which) => (
              <li key={which} className="max-w-full">
                <Button variant="glass" className="max-w-full rounded-tile py-2 text-left" onClick={() => start(which)}>
                  <span className="min-w-0 break-words">
                    {team.label} <span className="text-slate">{team.players.length === 1 ? "1 player" : `${team.players.length} players`}</span>
                  </span>
                </Button>
              </li>
            ))}
          </ul>
          <div className="mt-4 -ml-3 flex flex-wrap items-center gap-3">
            <Button variant="quiet" onClick={() => setView({ kind: "drop" })}>
              Drop a different file
            </Button>
            {notNow}
          </div>
          {notFinished}
        </motion.div>
      ) : view.kind === "stats" ? (
        <motion.div key={`stats-${view.which}`} variants={presets.rise} initial="hidden" animate="shown" exit="exit">
          <StatsOffer
            players={found[view.which].players}
            onUse={() => void build(found[view.which].draft, view.which)}
            onOther={() => setView({ kind: "drop" })}
          >
            {notNow}
          </StatsOffer>
          {notFinished}
        </motion.div>
      ) : view.kind === "added" ? (
        <motion.div key={`added-${made.length}`} variants={presets.rise} initial="hidden" animate="shown" exit="exit">
          <p role="status" className="text-title">
            {view.board.name} {view.board.mascot} saved, with {view.board.players.length === 1 ? "1 player" : `${view.board.players.length} players`}
          </p>
          <WorthALook notes={view.board.notes} className="mt-4" />
          {addOthers ? <div className="mt-6">{addOthers}</div> : null}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button variant={addOthers ? "quiet" : "primary"} disabled={busy !== null} working={busy === "home"} onClick={() => void finish("home")}>
              Done
            </Button>
          </div>
          {notFinished}
        </motion.div>
      ) : view.kind === "ask" ? (
        <motion.div key={`ask-${view.which ?? 0}`} variants={presets.rise} initial="hidden" animate="shown" exit="exit">
          <AskTeam
            draft={view.draft}
            from={found[view.which ?? 0]?.from ?? "roster"}
            onDone={(draft) => void build(draft, view.which ?? 0, true)}
            skipping={busy === "skip"}
            // A team already saved from this upload stays: Cancel only leaves this one out.
            onSkip={() => (saved ? void finish("home") : inTeams ? setView({ kind: "drop" }) : void finish("skip"))}
            skipLabel={inTeams ? "Cancel" : "Not now"}
          />
        </motion.div>
      ) : (
        <motion.div key="drop" variants={presets.fade} initial="hidden" animate="shown" exit="exit">
          {view.kind === "failed" ? (
            <>
              <p role="alert" className="mb-5 flex items-start gap-2 text-danger">
                <TriangleAlert aria-hidden="true" className="mt-1 size-5 shrink-0" />
                {/* A line for each file, when they had different troubles. */}
                <span className="min-w-0 break-words whitespace-pre-line">{view.message}</span>
              </p>
              {view.again ? (
                <Button className="mb-6" onClick={view.again}>
                  Try again
                </Button>
              ) : (
                <OneQuestion className="mb-6" question="What were you trying to upload?" onSend={(answer) => sendFeedback("upload", answer)} />
              )}
            </>
          ) : null}
          <UploadRow
            title={view.kind === "failed" ? "Try another file" : "Drop your roster here"}
            hint="A PDF, photo, spreadsheet or Word file. Or paste it."
            onFiles={(files) => void upload(files, null)}
            onText={(text) => void upload([], text)}
            disabled={!hydrated}
          />
          <div className="mt-3 flex items-center justify-between gap-6">
            <p className="text-slate">{PRIVACY}</p>
            {inTeams && saved ? (
              <Button variant="quiet" disabled={busy !== null} working={busy === "home"} onClick={() => void finish("home")}>
                Done
              </Button>
            ) : inTeams && onCancel ? (
              <Button variant="quiet" onClick={onCancel}>
                Cancel
              </Button>
            ) : null}
          </div>
          {notNow ? <div className="mt-8">{notNow}</div> : null}
          {notFinished}
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (inTeams) {
    return (
      <MotionRoot>
        {intro && !saved ? <p className="mb-6 text-lead text-slate">{intro}</p> : null}
        <div className="max-w-[44rem]">{panel}</div>
      </MotionRoot>
    );
  }

  return (
    <MotionRoot>
      <div className="grid w-full max-w-[1120px] items-center gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div>
          <StepLine step="roster" />
          <h1 className="mt-2 text-hero font-light text-balance">Upload Your First Roster to Get Started</h1>
          <p className="mt-4 max-w-[34rem] text-lead text-slate">
            Drop in the roster of any team you call. StatCast reads it and makes that team&apos;s board, ready for your first game.
          </p>
        </div>
        <div className="min-h-[19rem] content-center">{panel}</div>
      </div>
    </MotionRoot>
  );
}

/** "The roster didn't say the team's name or its mascot." */
function missingLine(draft: TeamDraft, from: FoundTeam["from"]): string {
  const missing = [
    draft.name ? null : "the team's name",
    draft.mascot ? null : "its mascot",
    draft.sport ? null : "the sport",
    draft.color ? null : draft.name && draft.mascot && draft.sport ? "the team's color" : "its color",
  ].filter((part): part is string => part !== null);
  const list = missing.length > 1 ? `${missing.slice(0, -1).join(", ")} or ${missing[missing.length - 1]}` : missing[0];
  return `The ${from} didn't say ${list}.`;
}

/** Only what the file didn't say: the team's name, its mascot, its sport, its color. */
function AskTeam({
  draft,
  from,
  onDone,
  skipping,
  onSkip,
  skipLabel = "Not now",
}: {
  draft: TeamDraft;
  from: FoundTeam["from"];
  onDone: (draft: TeamDraft) => void;
  skipping: boolean;
  onSkip: () => void;
  /** "Not now" on screen 3; on Teams it only goes back to the drop box, so "Cancel". */
  skipLabel?: string;
}) {
  const [name, setName] = useState(draft.name ?? "");
  const [mascot, setMascot] = useState(draft.mascot ?? "");
  const [sport, setSport] = useState<SportCode | null>(draft.sport);
  const [color, setColor] = useState(draft.color);
  const ready = cleanTeamName(name) !== "" && mascot.trim() !== "" && sport !== null;

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (ready) onDone({ ...draft, name: cleanTeamName(name), mascot: mascot.trim(), sport, color });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      <div>
        {draft.name ? <p className="text-title">{[draft.name, draft.mascot].filter(Boolean).join(" ")}</p> : null}
        <p className={draft.name ? "mt-1 text-slate" : "text-title"}>{missingLine(draft, from)}</p>
      </div>
      {draft.name ? null : (
        <LineInput
          label="Team name"
          hint={'Like "Lakeview" or "Saint Brendan Prep"'}
          maxLength={TEAM_NAME_MAX}
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      )}
      {draft.mascot ? null : (
        <LineInput
          label="Mascot"
          hint={'Like "Lakers"'}
          maxLength={MASCOT_MAX}
          autoFocus={Boolean(draft.name)}
          value={mascot}
          onChange={(e) => setMascot(e.target.value)}
        />
      )}
      {draft.sport ? null : (
        <fieldset>
          <legend className="text-slate">Sport</legend>
          <div className="mt-3 flex flex-wrap gap-2.5">
            {SPORTS.filter((option) => !option.soon).map((option) => (
              <ChoicePill key={option.code} selected={sport === option.code} onClick={() => setSport(option.code)}>
                {option.label}
              </ChoicePill>
            ))}
          </div>
        </fieldset>
      )}
      {draft.color ? null : <ColorLine label="Team color" value={color} empty="You can also pick it later" onChange={setColor} />}
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" className="min-w-48" disabled={!ready || skipping}>
          Build my board
        </Button>
        {/* SPEC: "For each thing, there is a not now button." */}
        <Button variant="quiet" working={skipping} onClick={onSkip}>
          {skipLabel}
        </Button>
      </div>
    </form>
  );
}

/** The first board, with the "Looks right?" check above it and any problems quietly under it. */
function Board({
  board,
  more,
  busy,
  problem,
  onFinish,
}: {
  board: FirstBoard;
  /** Another team in the same upload, ready to add. */
  more: ReactNode;
  busy: "home" | "fix" | "skip" | null;
  problem?: string;
  onFinish: (how: "home" | "fix") => void;
}) {
  return (
    <MotionRoot>
      <motion.section
        variants={presets.fade}
        initial="hidden"
        animate="shown"
        transition={transitions.gentle}
        className="w-full max-w-[1200px]"
        aria-labelledby="board-title"
      >
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
          <div>
            <StepLine step="roster" />
            <h1 id="board-title" className="text-display font-light">
              {board.name} {board.mascot}
            </h1>
            <p className="mt-2 text-lead text-slate">
              {SPORT_LABEL[board.sport]}, {board.season}. {board.players.length === 1 ? "1 player" : `${board.players.length} players`}.
            </p>
            <p className="mt-2 max-w-[38rem] text-lead">Your team is saved. If this looks right, next is Home, where you create a game.</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <p className="text-title">Looks right?</p>
            <Button className="min-w-28" disabled={busy !== null} working={busy === "home"} onClick={() => onFinish("home")}>
              Yes
            </Button>
            <Button variant="glass" disabled={busy !== null} working={busy === "fix"} onClick={() => onFinish("fix")}>
              Something&apos;s off
            </Button>
          </div>
        </div>
        {problem ? (
          <p role="alert" className="mt-4 text-danger">
            {problem}
          </p>
        ) : null}

        {more ? <div className="mt-8">{more}</div> : null}
        <BoardPreview players={board.players} className="mt-10" />

        <WorthALook notes={board.notes} className="mt-10" />
      </motion.section>
    </MotionRoot>
  );
}
