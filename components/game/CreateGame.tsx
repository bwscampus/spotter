"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ds/Button";
import { ColorLine } from "@/components/ds/ColorLine";
import { LineInput } from "@/components/ds/LineInput";
import { StadiumMark } from "@/components/ds/StadiumMark";
import { RosterForm, type RosterActions } from "@/components/onboarding/RosterForm";
import { addTeamLine, slotLabel, slotToAdd, sportWarning, zoneLabel, type GameTeam, type Slot } from "@/lib/createGame";
import { startQuestion } from "@/lib/games";
import { presets } from "@/lib/motion/presets";
import { findSameNames, type TeamPlayer } from "@/lib/sameNames";
import type { Storyline, StorylineSetup } from "@/lib/storylines/types";
import { cn } from "@/lib/utils";
import { SameNames } from "./SameNames";
import { StartQuestion } from "./StartQuestion";
import { StorylinesSetup, withDrafts, type StoryAbout, type StoryDrafts } from "./StorylinesSetup";
import { TeamLine } from "./TeamLine";

// =============================================================================
// Create Game (SPEC, Create Game; Jed, Dec 2 and 30). Two team lines with the
// neutral site button between them. While one is missing, the page says so and
// its drop box is right there, so the other team is added without leaving.
// Once both have a team: when the game is, the calm "Same or similar names"
// list (or nothing), and one line for the storylines, folded until Review. The
// buttons float at the bottom of the window, so they're never scrolled away:
// Schedule game, or Start game now. The same page changes a scheduled game,
// where the blue button is Save changes and leaving with changes asks first.
// =============================================================================

export type { TeamPlayer };

export interface GameChoice {
  home: GameTeam;
  away: GameTeam;
  neutral: boolean;
  /** The announcer's pick per same-name group: player ids, never names. */
  picks: string[];
  /** The announcer's storyline choices, or null for the list as it comes (each team's top 12 pinned). */
  storylines: StorylineSetup | null;
}

export interface ScheduleInput extends GameChoice {
  /** The start, as an instant. */
  startsAt: Date;
  /** The browser's time zone ("America/Chicago"), for the reminder emails. */
  timeZone: string;
}

export interface CreateGameActions {
  /** The team's players for the names list, or null when they didn't load (asked again after RETRY_MS). */
  playersFor: (teamId: string) => Promise<TeamPlayer[] | null>;
  /** The drop box that adds a team here: reads the file, makes the team, and hands it back for its line (two, when the file had both). */
  addTeam: Pick<RosterActions, "read" | "build"> & { teams: () => GameTeam[] };
  /** Saves the scheduled game. On success the caller moves on. */
  schedule: (input: ScheduleInput) => Promise<{ ok: true } | { ok: false; error: string }>;
  /** Starts the game with the choices made here. On success the caller moves on; an error shows under the buttons. */
  start: (choice: GameChoice) => Promise<{ ok: true } | { ok: false; error: string }> | void;
  /** Saves a color picked for a team that has none. False when it didn't save. */
  colorFor?: (teamId: string, color: string | null) => Promise<boolean>;
  /** The two teams' storylines, worked out from their uploads, and who one can be about; null when they didn't load. */
  storylinesFor?: (homeId: string, awayId: string) => Promise<{ rows: Storyline[]; abouts: StoryAbout[] } | null>;
}

/** How long before a team's players are asked for again after a failed read. */
export const RETRY_MS = 3000;

/** What a browser asks when a page with unsaved changes is about to go. */
const LEAVE = "Your changes to this game aren't saved. Leave without saving?";
/** The same for a game that isn't made yet, once its storylines have been worked on. */
const LEAVE_NEW = "This game isn't saved, and neither are your storylines. Leave anyway?";
/** A storyline was left half typed. */
const FINISH_STORY = "One of your storylines isn't finished. Fix it or cancel it first.";

const two = (n: number) => String(n).padStart(2, "0");
/** An instant as this browser's date and time inputs take it. */
const localParts = (iso: string) => {
  const at = new Date(iso);
  return { date: `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`, time: `${two(at.getHours())}:${two(at.getMinutes())}` };
};

const subscribeNever = () => () => {};
/** The browser's time zone; empty on the server. */
function useTimeZone(): string {
  return useSyncExternalStore(
    subscribeNever,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => "",
  );
}

/** Colors picked here for teams that had none (Jed, Dec 29), each saved to its team at once. */
function useTeamColors(save: CreateGameActions["colorFor"]) {
  const [picked, setPicked] = useState<Record<string, string | null>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const saving = useRef<Promise<boolean>>(Promise.resolve(true));
  return {
    of: (id: string) => picked[id] ?? null,
    /** The team whose color didn't save. */
    failed,
    pick: async (id: string, color: string | null) => {
      const before = picked[id] ?? null;
      setPicked((known) => ({ ...known, [id]: color }));
      const answer = Promise.resolve(save?.(id, color) ?? false);
      // Every one still on its way, not just the last.
      saving.current = Promise.all([saving.current, answer]).then(([a, b]) => a && b);
      const ok = await answer;
      if (!ok) setPicked((known) => ({ ...known, [id]: before }));
      setFailed(ok ? null : id);
    },
    /** The game waits for a color still being saved, or its board would open gray. False when it didn't save, which its line says; the next press goes on without it. */
    saved: async () => {
      const ok = await saving.current;
      saving.current = Promise.resolve(true);
      return ok;
    },
  };
}

/** Asks before a page with unsaved changes is left: closing the tab, any link on the page, and the browser's Back (Jed, Dec 30). `leaving`: we're the ones going. */
function useLeaveWarning(unsaved: boolean, question: string, leaving: { readonly current: boolean }) {
  useEffect(() => {
    if (!unsaved) return;
    const onUnload = (event: BeforeUnloadEvent) => {
      if (!leaving.current) event.preventDefault();
    };
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      const newTab = event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0 || link?.getAttribute("target") === "_blank";
      if (!link || newTab || leaving.current || window.confirm(question)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    // Back and Forward inside the app load no page, so only the browser's navigation event hears them (Chrome and Edge have it).
    const onNavigate = (event: Event) => {
      if ((event as Event & { navigationType?: string }).navigationType !== "traverse" || !event.cancelable || leaving.current || window.confirm(question))
        return;
      event.preventDefault();
    };
    const { navigation } = window as Window & { navigation?: EventTarget };
    navigation?.addEventListener("navigate", onNavigate);
    window.addEventListener("beforeunload", onUnload);
    // Before the link's own handler hears it.
    document.addEventListener("click", onClick, true);
    return () => {
      navigation?.removeEventListener("navigate", onNavigate);
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [unsaved, question, leaving]);
}

export function CreateGame({
  teams: saved,
  initial,
  actions,
}: {
  teams: readonly GameTeam[];
  initial?: {
    home?: GameTeam | null;
    away?: GameTeam | null;
    neutral?: boolean;
    /** A scheduled game being changed (a click on its row on Games): its start time and saved picks. */
    editing?: { startsAt: string; picks: string[]; storylines?: StorylineSetup | null };
    /** For the mockups: storyline choices already made, a storyline open for editing, or the add form open. */
    storylines?: { setup?: StorylineSetup | null; editing?: string; adding?: boolean };
  };
  actions: CreateGameActions;
}) {
  const editing = initial?.editing ?? null;
  // Teams added here, on top of the ones the page came with.
  const [added, setAdded] = useState<GameTeam[]>([]);
  const teams = useMemo(() => [...added, ...saved.filter((team) => !added.some((mine) => mine.id === team.id))], [added, saved]);
  const [home, setHome] = useState<GameTeam | null>(initial?.home ?? null);
  const [away, setAway] = useState<GameTeam | null>(initial?.away ?? null);
  const [neutral, setNeutral] = useState(initial?.neutral ?? false);
  // The line picked last carries the two-sports warning: it's the pick that made them differ.
  const [lastPicked, setLastPicked] = useState<Slot>("away");
  const [players, setPlayers] = useState<Record<string, TeamPlayer[]>>({});
  const [chosen, setPicks] = useState<Record<string, string>>({});
  // A game being changed keeps its saved picks until another is clicked.
  const savedPicks = useMemo(() => new Set(editing?.picks ?? []), [editing?.picks]);
  // Only what was typed: a game being changed shows its own time until then, in this browser's zone.
  const [typed, setTyped] = useState<{ date?: string; time?: string }>({});
  // "Add a team" was picked in this line, or its drop box is in use.
  const [adding, setAdding] = useState<Slot | null>(null);
  // A file is being read in the drop box, and whether its line was filled by hand meanwhile.
  const reading = useRef(false);
  const filled = useRef(false);
  const [question, setQuestion] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const color = useTeamColors(actions.colorFor);
  const timeZone = useTimeZone();
  const own = editing && timeZone ? localParts(editing.startsAt) : { date: "", time: "" };
  const { date, time } = { ...own, ...typed };
  const formId = useId();
  const leaving = useRef(false);

  // The game's storylines: worked out for the two teams picked, and the announcer's choices. Other teams start the list again.
  const [stories, setStories] = useState<{ pair: string; rows: Storyline[]; abouts: StoryAbout[] } | null>(null);
  const pair = home && away ? `${home.id}:${away.id}` : null;
  // The choices and the teams they were made for: a scheduled game's saved ones go with the teams the page opened with.
  const [storySetup, setStorySetupFor] = useState<{ pair: string | null; setup: StorylineSetup | null }>(() => ({
    pair,
    setup: editing?.storylines ?? initial?.storylines?.setup ?? null,
  }));
  // What's typed in a storyline form that's still open: it counts as saved when the game is (never dropped without a word).
  const [drafts, setDrafts] = useState<StoryDrafts>({});
  const [unfinished, setUnfinished] = useState(false);
  const firstPair = useRef(pair);
  const { storylinesFor, playersFor } = actions;
  useEffect(() => {
    if (!pair || !home || !away || !storylinesFor) return;
    let current = true;
    void storylinesFor(home.id, away.id).then((got) => {
      if (!current || !got) return;
      setStories({ pair, ...got });
      if (pair !== firstPair.current) {
        setStorySetupFor({ pair, setup: null });
        setDrafts({});
      }
      firstPair.current = pair;
    });
    return () => {
      current = false;
    };
  }, [pair, home, away, storylinesFor]);

  // Read each picked team's players once, for the names list: one request per team, even while the other line changes.
  const asked = useRef(new Set<string>());
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    for (const team of [home, away]) {
      if (!team || asked.current.has(team.id)) continue;
      const id = team.id;
      asked.current.add(id);
      void playersFor(id).then((list) => {
        if (list) setPlayers((known) => ({ ...known, [id]: list }));
        // Didn't load: ask again a moment later. The list is a help, never a blocker, so nothing else waits on it.
        else
          setTimeout(() => {
            asked.current.delete(id);
            setRetry((n) => n + 1);
          }, RETRY_MS);
      });
    }
  }, [home, away, playersFor, retry]);

  const both = home && away ? { home, away } : null;
  const homePlayers = home ? players[home.id] : undefined;
  const awayPlayers = away ? players[away.id] : undefined;
  const groups = useMemo(() => {
    if (!homePlayers || !awayPlayers) return [];
    return findSameNames(
      homePlayers.map((player) => ({ ...player, side: "home" as const })),
      awayPlayers.map((player) => ({ ...player, side: "away" as const })),
    );
  }, [homePlayers, awayPlayers]);

  const picks = useMemo(() => {
    const merged: Record<string, string> = {};
    for (const group of groups) {
      const pick = chosen[group.key] ?? group.players.find((player) => savedPicks.has(player.id))?.id;
      if (pick) merged[group.key] = pick;
    }
    return merged;
  }, [groups, chosen, savedPicks]);

  const shortName = (team: GameTeam) => team.mascot ?? team.school;
  const typedStories = stories?.pair === pair ? Object.values(drafts) : [];
  const setupNow = storySetup.pair === pair ? storySetup.setup : null;
  const choice = (): GameChoice | null =>
    both
      ? {
          ...both,
          neutral,
          picks: groups.map((group) => picks[group.key]).filter((id): id is string => Boolean(id)),
          // Only choices made for these two teams: another pair's keys and notes aren't theirs.
          storylines: stories?.pair === pair ? withDrafts(stories.rows, setupNow, typedStories) : setupNow,
        }
      : null;
  /** A storyline that can't be saved as it's typed: say so instead of leaving it out. */
  const storyLeft = () => {
    const left = typedStories.includes("fix");
    setUnfinished(left);
    if (left) setError(FINISH_STORY);
    return left;
  };

  // Untouched, a game keeps its exact start.
  const moved = (typed.date ?? own.date) !== own.date || (typed.time ?? own.time) !== own.time;
  const startsAt = editing && !moved ? new Date(editing.startsAt) : date && time ? new Date(`${date}T${time}`) : null;

  const unsaved =
    editing !== null &&
    (moved ||
      home?.id !== initial?.home?.id ||
      away?.id !== initial?.away?.id ||
      neutral !== (initial?.neutral ?? false) ||
      Object.values(chosen).some((id) => !savedPicks.has(id)) ||
      storySetup.setup !== (editing.storylines ?? null) ||
      typedStories.length > 0);
  const storiesOnly = editing === null && both !== null && (typedStories.length > 0 || (setupNow !== null && setupNow !== initial?.storylines?.setup));
  useLeaveWarning(unsaved || storiesOnly, storiesOnly ? LEAVE_NEW : LEAVE, leaving);

  const schedule = async () => {
    const game = choice();
    if (!game || saving || !startsAt || Number.isNaN(startsAt.getTime()) || storyLeft()) return;
    if (startsAt.getTime() < Date.now() && (!editing || moved)) {
      setError("Pick a start time that hasn't passed.");
      return;
    }
    setError(null);
    setSaving(true);
    if (!(await color.saved())) {
      setSaving(false);
      return;
    }
    leaving.current = true;
    const result = await actions.schedule({ ...game, startsAt, timeZone });
    if (!result.ok) {
      leaving.current = false;
      setSaving(false);
      setError(result.error);
    }
  };

  const start = async () => {
    const game = choice();
    if (!game || starting || storyLeft()) return;
    setError(null);
    setStarting(true);
    if (!(await color.saved())) {
      setStarting(false);
      return;
    }
    leaving.current = true;
    const result = await actions.start(game);
    if (result && !result.ok) {
      leaving.current = false;
      setStarting(false);
      setQuestion(null);
      setError(result.error);
    }
  };

  /** Start game: at once for a new game, and for a scheduled one on its day; otherwise it asks (Jed, Dec 30). */
  const onStart = () => {
    // An emptied date or time box: the game's saved start still says which day it is.
    const ask = editing ? startQuestion({ startsAt: startsAt?.toISOString() ?? editing.startsAt }, Date.now(), timeZone) : null;
    if (ask) setQuestion(ask);
    else void start();
  };

  // The line whose team is still missing, with its drop box under the lines.
  const missing = slotToAdd({ home, away, adding, teams: teams.length });

  const put = (slot: Slot, team: GameTeam | null) => {
    (slot === "home" ? setHome : setAway)(team);
    if (!team) return;
    setLastPicked(slot);
    if (adding !== slot) return;
    // Being read: the box stays, so what it asks or says isn't lost, and the team it makes leaves this line alone.
    if (reading.current) filled.current = true;
    else setAdding(null);
  };

  const line = (slot: Slot) => {
    const team = slot === "home" ? home : away;
    const other = slot === "home" ? away : home;
    const otherSlot: Slot = slot === "home" ? "away" : "home";
    const teamLine = (
      <TeamLine
        label={slotLabel(slot, neutral)}
        teams={teams}
        team={team}
        other={other}
        otherLabel={slotLabel(otherSlot, neutral)}
        warning={slot === lastPicked ? sportWarning(team, other, otherSlot, neutral) : null}
        onAdd={() => setAdding(slot)}
        onPick={(next) => put(slot, next)}
      />
    );
    return (
      <div>
        {teamLine}
        {team && !team.color && actions.colorFor ? (
          <>
            <ColorLine
              key={team.id}
              label={`${team.school} color`}
              value={color.of(team.id)}
              empty="No color yet"
              className="mt-4"
              onChange={(next) => void color.pick(team.id, next)}
            />
            {color.failed === team.id ? (
              <p role="alert" className="mt-2 text-danger">
                That color didn&apos;t save. Try again in a moment.
              </p>
            ) : null}
          </>
        ) : null}
      </div>
    );
  };

  return (
    <div>
      <h1 className="text-hero font-light">{editing ? "Edit game" : "Create game"}</h1>

      <div className="mt-block grid max-w-[64rem] grid-cols-[1fr_auto_1fr] items-start gap-x-8">
        {line("home")}
        <NeutralSite on={neutral} onChange={setNeutral} />
        {line("away")}
      </div>

      {missing ? (
        <section aria-label="Add a team" className="mt-block max-w-[44rem]">
          <RosterForm
            key={missing}
            inTeams
            intro={addTeamLine({ slot: missing, home, away, teams, neutral, gone: editing !== null && !adding && !initial?.[missing] })}
            onCancel={
              adding && slotToAdd({ home, away, adding: null, teams: teams.length }) !== missing
                ? () => {
                    reading.current = false;
                    setAdding(null);
                  }
                : undefined
            }
            actions={{
              read: async (upload) => {
                // In use: it stays for this line, whatever is picked meanwhile.
                setAdding(missing);
                reading.current = true;
                filled.current = false;
                const read = await actions.addTeam.read(upload);
                if (!read.ok) reading.current = false;
                return read;
              },
              build: actions.addTeam.build,
              finish: async () => {
                const [team, second] = actions.addTeam.teams();
                if (!team) return { ok: false };
                setAdded((known) => [team, ...(second ? [second] : []), ...known]);
                reading.current = false;
                if (!filled.current) put(missing, team);
                // Both teams were in the upload: the other one goes on the other line, if that's still empty.
                const across = missing === "home" ? "away" : "home";
                if (second && !(across === "home" ? home : away)) put(across, second);
                setAdding(null);
                return { ok: true };
              },
            }}
          />
        </section>
      ) : null}

      {both ? (
        <form
          id={formId}
          aria-label="When is it?"
          className="mt-block flex max-w-[64rem] flex-wrap items-end gap-x-8 gap-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void schedule();
          }}
        >
          <LineInput
            label="Date"
            type="date"
            required
            value={date}
            onChange={(event) => setTyped((was) => ({ ...was, date: event.target.value }))}
            className="w-[13rem]"
          />
          <LineInput
            label="Start time"
            type="time"
            step={300}
            required
            value={time}
            onChange={(event) => setTyped((was) => ({ ...was, time: event.target.value }))}
            className="w-[11rem]"
          />
          <p className="pb-3 text-slate">{timeZone ? zoneLabel(timeZone) : null}</p>
        </form>
      ) : null}

      {both ? (
        <SameNames
          groups={groups}
          picks={picks}
          teamOf={(player) => shortName(player.side === "home" ? both.home : both.away)}
          onPick={(key, id) => setPicks((known) => ({ ...known, [key]: id }))}
        />
      ) : null}

      {both && stories?.pair === pair ? (
        <StorylinesSetup
          rows={stories.rows}
          abouts={stories.abouts}
          setup={setupNow}
          onChange={(setup) => setStorySetupFor({ pair, setup })}
          onDrafts={setDrafts}
          unfinished={unfinished}
          startEditing={initial?.storylines?.editing ?? null}
          startAdding={initial?.storylines?.adding ?? false}
        />
      ) : null}

      <AnimatePresence initial={false}>
        {both ? (
          // Floats at the bottom of the window, so a long list of storylines never hides it; the page fades out behind it.
          <motion.div
            key="actions"
            variants={presets.rise}
            initial="hidden"
            animate="shown"
            exit="exit"
            className="sticky bottom-0 z-10 mt-6 max-w-[64rem] bg-linear-to-t from-page from-80% to-transparent pt-8 pb-4"
          >
            <div className="frosted-strong rounded-glass px-5 py-3">
              {error ? (
                <p role="alert" className="pb-2 text-danger">
                  {error}
                </p>
              ) : null}
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" form={formId} working={saving} disabled={starting}>
                  {editing ? "Save changes" : "Schedule game"}
                </Button>
                {unsaved ? <p className="text-slate">Not saved yet</p> : null}
                <Button variant="glass" working={starting && !question} disabled={saving || starting} onClick={onStart} className={cn(editing && "ml-auto")}>
                  {editing ? "Start game" : "Start game now"}
                </Button>
              </div>
              <StartQuestion question={question} working={starting} onYes={() => void start()} onNo={() => setQuestion(null)} className="mt-3 justify-end" />
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/** The small stadium button between the lines. Its name shows on hover and focus (SPEC). */
function NeutralSite({ on, onChange }: { on: boolean; onChange: (next: boolean) => void }) {
  return (
    <span className="group/neutral relative mt-9 inline-flex">
      <button
        type="button"
        aria-pressed={on}
        aria-label="Neutral site"
        onClick={() => onChange(!on)}
        className={cn(
          "inline-flex size-12 items-center justify-center rounded-pill transition-[background-color,color] duration-200 focus-visible:outline-2 focus-visible:outline-azure",
          on ? "bg-azure text-on-azure hover:bg-azure-hover" : "frosted-strong text-slate hover:text-ink",
        )}
      >
        <StadiumMark className="size-6" />
      </button>
      <span
        role="tooltip"
        aria-hidden="true"
        className="frosted-strong pointer-events-none absolute top-full left-1/2 mt-2 w-max -translate-x-1/2 rounded-md px-4 py-2 text-ink opacity-0 transition-opacity duration-150 group-has-[:focus-visible]/neutral:opacity-100 group-hover/neutral:opacity-100"
      >
        {on ? "Neutral site: on" : "Neutral site"}
      </span>
    </span>
  );
}
