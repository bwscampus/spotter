"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ds/Button";
import { ColorLine } from "@/components/ds/ColorLine";
import { LineInput } from "@/components/ds/LineInput";
import { StadiumMark } from "@/components/ds/StadiumMark";
import { slotLabel, sportWarning, zoneLabel, type GameTeam, type Slot } from "@/lib/createGame";
import { presets } from "@/lib/motion/presets";
import { findSameNames, type TeamPlayer } from "@/lib/sameNames";
import type { Storyline, StorylineSetup } from "@/lib/storylines/types";
import { cn } from "@/lib/utils";
import { SameNames } from "./SameNames";
import { StorylinesSetup, type StoryAbout } from "./StorylinesSetup";
import { TeamLine } from "./TeamLine";

// =============================================================================
// Create Game (SPEC, Create Game; Jed, Dec 2). Two team lines with the neutral
// site button between them; once both have a team, Schedule game and Start
// game. Schedule opens a date line and a Start time line in the announcer's
// time zone. Under the buttons, the calm "Same or similar names" list, or
// nothing, then the game's storylines (Jed, Dec 4): pinned, hidden, edited,
// added and ordered here, saved with Schedule game or Start game.
// =============================================================================

export type { TeamPlayer };

export interface GameChoice {
  home: GameTeam;
  away: GameTeam;
  neutral: boolean;
  /** The announcer's pick per same-name group: player ids, never names. */
  picks: string[];
  /** The announcer's storyline choices, or null for the list as it comes (the top 5 pinned). */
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
  /** Where "Upload a new team" goes for a line, carrying what's already picked. */
  uploadHref: (slot: Slot, state: { home: GameTeam | null; away: GameTeam | null; neutral: boolean }) => string;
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

export function CreateGame({
  teams,
  initial,
  actions,
}: {
  teams: readonly GameTeam[];
  initial?: {
    home?: GameTeam | null;
    away?: GameTeam | null;
    neutral?: boolean;
    scheduling?: boolean;
    /** A scheduled game being changed (a click on its row on Games): its start time and saved picks. */
    editing?: { startsAt: string; picks: string[]; storylines?: StorylineSetup | null };
    /** For the mockups: storyline choices already made, a storyline open for editing, or the add form open. */
    storylines?: { setup?: StorylineSetup | null; editing?: string; adding?: boolean };
  };
  actions: CreateGameActions;
}) {
  const [home, setHome] = useState<GameTeam | null>(initial?.home ?? null);
  const [away, setAway] = useState<GameTeam | null>(initial?.away ?? null);
  const [neutral, setNeutral] = useState(initial?.neutral ?? false);
  // The line picked last carries the two-sports warning: it's the pick that made them differ.
  const [lastPicked, setLastPicked] = useState<Slot>("away");
  const [players, setPlayers] = useState<Record<string, TeamPlayer[]>>({});
  const [chosen, setPicks] = useState<Record<string, string>>({});
  // A game being changed keeps its saved picks until another is clicked.
  const saved = useMemo(() => new Set(initial?.editing?.picks ?? []), [initial?.editing?.picks]);
  const [scheduling, setScheduling] = useState(initial?.scheduling ?? false);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const color = useTeamColors(actions.colorFor);
  const timeZone = useTimeZone();

  // The game's storylines: worked out for the two teams picked, and the announcer's choices. Other teams start the list again.
  const [stories, setStories] = useState<{ pair: string; rows: Storyline[]; abouts: StoryAbout[] } | null>(null);
  const pair = home && away ? `${home.id}:${away.id}` : null;
  // The choices and the teams they were made for: a scheduled game's saved ones go with the teams the page opened with.
  const [storySetup, setStorySetupFor] = useState<{ pair: string | null; setup: StorylineSetup | null }>(() => ({
    pair,
    setup: initial?.editing?.storylines ?? initial?.storylines?.setup ?? null,
  }));
  const firstPair = useRef(pair);
  useEffect(() => {
    if (!pair || !home || !away || !actions.storylinesFor) return;
    let current = true;
    void actions.storylinesFor(home.id, away.id).then((got) => {
      if (!current || !got) return;
      setStories({ pair, ...got });
      if (pair !== firstPair.current) setStorySetupFor({ pair, setup: null });
      firstPair.current = pair;
    });
    return () => {
      current = false;
    };
  }, [pair, home, away, actions]);

  // Read each picked team's players once, for the names list: one request per team, even while the other line changes.
  const asked = useRef(new Set<string>());
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    for (const team of [home, away]) {
      if (!team || asked.current.has(team.id)) continue;
      const id = team.id;
      asked.current.add(id);
      void actions.playersFor(id).then((list) => {
        if (list) setPlayers((known) => ({ ...known, [id]: list }));
        // Didn't load: ask again a moment later. The list is a help, never a blocker, so nothing else waits on it.
        else
          setTimeout(() => {
            asked.current.delete(id);
            setRetry((n) => n + 1);
          }, RETRY_MS);
      });
    }
  }, [home, away, actions, retry]);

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
      const pick = chosen[group.key] ?? group.players.find((player) => saved.has(player.id))?.id;
      if (pick) merged[group.key] = pick;
    }
    return merged;
  }, [groups, chosen, saved]);

  /** Opens or closes the date and Start time lines; a game being changed opens on its own time, in this browser's zone. */
  const toggleScheduling = () => {
    if (!scheduling && initial?.editing && !date && !time) {
      const at = new Date(initial.editing.startsAt);
      const two = (n: number) => String(n).padStart(2, "0");
      setDate(`${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`);
      setTime(`${two(at.getHours())}:${two(at.getMinutes())}`);
    }
    setScheduling((open) => !open);
  };

  const shortName = (team: GameTeam) => team.mascot ?? team.school;
  const choice = (): GameChoice | null =>
    both
      ? {
          ...both,
          neutral,
          picks: groups.map((group) => picks[group.key]).filter((id): id is string => Boolean(id)),
          // Only choices made for these two teams: another pair's keys and notes aren't theirs.
          storylines: storySetup.pair === pair ? storySetup.setup : null,
        }
      : null;

  const startsAt = date && time ? new Date(`${date}T${time}`) : null;

  const schedule = async () => {
    const game = choice();
    if (!game || !startsAt || Number.isNaN(startsAt.getTime())) return;
    if (startsAt.getTime() < Date.now() && startsAt.getTime() !== (initial?.editing ? Date.parse(initial.editing.startsAt) : NaN)) {
      setError("Pick a start time that hasn't passed.");
      return;
    }
    setError(null);
    setSaving(true);
    if (!(await color.saved())) {
      setSaving(false);
      return;
    }
    const result = await actions.schedule({ ...game, startsAt, timeZone });
    if (!result.ok) {
      setSaving(false);
      setError(result.error);
    }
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
        warning={slot === lastPicked ? sportWarning(team, other, otherSlot, neutral) : null}
        uploadHref={actions.uploadHref(slot, { home, away, neutral })}
        onPick={(next) => {
          (slot === "home" ? setHome : setAway)(next);
          if (next) setLastPicked(slot);
        }}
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
      <h1 className="text-hero font-light">{initial?.editing ? "Change game" : "Create game"}</h1>

      <div className="mt-block grid max-w-[64rem] grid-cols-[1fr_auto_1fr] items-start gap-x-8">
        {line("home")}
        <NeutralSite on={neutral} onChange={setNeutral} />
        {line("away")}
      </div>

      <AnimatePresence initial={false}>
        {both ? (
          <motion.div key="actions" variants={presets.rise} initial="hidden" animate="shown" exit="exit" className="mt-block max-w-[64rem]">
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="glass" aria-expanded={scheduling} onClick={toggleScheduling} className={cn(scheduling && "bg-ink/[0.07]")}>
                Schedule game
              </Button>
              <Button
                variant={scheduling ? "glass" : "primary"}
                working={starting}
                onClick={async () => {
                  const game = choice();
                  if (!game || starting) return;
                  setStartError(null);
                  setStarting(true);
                  if (!(await color.saved())) {
                    setStarting(false);
                    return;
                  }
                  const result = await actions.start(game);
                  if (result && !result.ok) {
                    setStarting(false);
                    setStartError(result.error);
                  }
                }}
              >
                Start game
              </Button>
            </div>
            {startError ? (
              <p role="alert" className="mt-4 text-danger">
                {startError}
              </p>
            ) : null}

            <AnimatePresence initial={false}>
              {scheduling ? (
                <motion.form
                  key="schedule"
                  variants={presets.rise}
                  initial="hidden"
                  animate="shown"
                  exit="exit"
                  className="mt-6 flex flex-wrap items-end gap-x-8 gap-y-4"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void schedule();
                  }}
                >
                  <LineInput label="Date" type="date" required value={date} onChange={(event) => setDate(event.target.value)} className="w-[13rem]" />
                  <LineInput
                    label="Start time"
                    type="time"
                    step={300}
                    required
                    value={time}
                    onChange={(event) => setTime(event.target.value)}
                    className="w-[11rem]"
                  />
                  <p className="pb-3 text-slate">{timeZone ? zoneLabel(timeZone) : null}</p>
                  <Button type="submit" working={saving} disabled={!startsAt}>
                    Schedule
                  </Button>
                  <Button variant="quiet" onClick={() => setScheduling(false)}>
                    Cancel
                  </Button>
                  {error ? (
                    <p role="alert" className="basis-full text-danger">
                      {error}
                    </p>
                  ) : null}
                </motion.form>
              ) : null}
            </AnimatePresence>
          </motion.div>
        ) : null}
      </AnimatePresence>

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
          setup={storySetup.pair === pair ? storySetup.setup : null}
          onChange={(setup) => setStorySetupFor({ pair, setup })}
          startEditing={initial?.storylines?.editing ?? null}
          startAdding={initial?.storylines?.adding ?? false}
        />
      ) : null}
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
