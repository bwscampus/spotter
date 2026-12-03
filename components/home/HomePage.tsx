"use client";

import { Check, Circle } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { ButtonLink, buttonClass } from "@/components/ds/Button";
import { MotionRoot } from "@/components/ds/MotionRoot";
import { Sparkline } from "@/components/ds/Signals";
import { LineTabs } from "@/components/ds/Tabs";
import { When, useTimeZone } from "@/components/games/GamesList";
import { DEFAULT_PERIOD, METRICS, PERIODS, hasNoActivity, metricLine, type Activity, type Period } from "@/lib/activity";
import { GAME_LINKS } from "@/lib/gameLinks";
import { matchup, whenLabel, type GameRow } from "@/lib/games";
import { presets } from "@/lib/motion/presets";
import { cn } from "@/lib/utils";
import { nextWelcomeIndex, welcomeLine } from "@/lib/welcome";

// =============================================================================
// Home (SPEC, Home Screen "Home" and the first-game checklist; Jed, Dec 2),
// top to bottom: the next three scheduled games with their four buttons, a
// welcome line that changes each visit, Create a team / Create a game / View
// games, the first-game checklist until a game has been called, and quiet
// activity charts with a period picker, or one friendly line with no data.
// =============================================================================

export interface Checklist {
  roster: boolean;
  game: boolean;
  micCheck: boolean;
  invite: boolean;
}

export interface HomeLinks {
  createTeam: string;
  createGame: string;
  games: string;
}

// The welcome line is picked once per page load in the browser, never on the
// server, so the two always agree; the last one shown is remembered so the
// next visit reads different.
const LAST_WELCOME = "statcast.welcome";
let picked: number | null = null;
function pickWelcome(): number {
  if (picked !== null) return picked;
  let last: number | null = null;
  try {
    const saved = Number.parseInt(window.localStorage.getItem(LAST_WELCOME) ?? "", 10);
    last = Number.isInteger(saved) ? saved : null;
  } catch {
    last = null;
  }
  picked = nextWelcomeIndex(last);
  try {
    window.localStorage.setItem(LAST_WELCOME, String(picked));
  } catch {
    // Private windows: a random line is fine.
  }
  return picked;
}
const subscribeNever = () => () => {};

export function HomePage({
  name,
  upcoming,
  checklist,
  activity,
  links,
  now,
}: {
  name: string | null;
  /** The next scheduled games, soonest first (at most three are shown). */
  upcoming: GameRow[];
  /** Null once a game has been called: the checklist is done with. */
  checklist: Checklist | null;
  activity: Activity;
  links: HomeLinks;
  /** The time the page was drawn, the same on the server and in the browser. */
  now: number;
}) {
  const timeZone = useTimeZone();
  const welcome = useSyncExternalStore(subscribeNever, pickWelcome, () => null);
  const [period, setPeriod] = useState<Period>(DEFAULT_PERIOD);
  const games = upcoming.slice(0, 3);
  const next = games[0];
  // Periods start at the browser's own midnight, so the lines wait for the browser (the server's zone may differ).
  const lines = useMemo(
    () => (timeZone ? METRICS.map((metric) => ({ ...metric, ...metricLine(activity[metric.key], period, new Date(now)) })) : null),
    [activity, period, now, timeZone],
  );
  // A new line on every visit, in-app ones too: the next mount picks again.
  useEffect(
    () => () => {
      picked = null;
    },
    [],
  );

  return (
    <MotionRoot>
      {/* The page's name comes first for screen readers; the games (an h2) are above the welcome. */}
      <h1 className="sr-only">Home</h1>

      {games.length > 0 ? (
        <section aria-labelledby="upcoming" className="mb-section">
          <h2 id="upcoming" className="text-title font-light">
            {games.length === 1 ? "Your next game" : "Your next games"}
          </h2>
          <ul className="mt-4 border-t border-rule">
            {games.map((game) => (
              <li key={game.id} className="group relative grid grid-cols-[9rem_1fr] gap-x-6 border-b border-rule py-3">
                <When label={timeZone ? whenLabel(game, timeZone) : null} />
                <div>
                  {/* The link covers the row, so a click opens the game to change it; the buttons sit above it. */}
                  <Link
                    href={GAME_LINKS.edit(game)}
                    className="block min-h-12 content-center text-lead after:absolute after:inset-0 after:content-[''] focus-visible:outline-none group-has-[:focus-visible]:underline"
                  >
                    {matchup(game)}
                  </Link>
                  <div className="relative z-10 mt-2 flex flex-wrap gap-2">
                    <Link href={GAME_LINKS.micCheck(game)} className={buttonClass("glass", "min-h-11 px-5")}>
                      Mic check
                    </Link>
                    <Link href={GAME_LINKS.testBoard(game)} className={buttonClass("glass", "min-h-11 px-5")}>
                      Test board
                    </Link>
                    <Link href={GAME_LINKS.invite(game)} className={buttonClass("glass", "min-h-11 px-5")}>
                      Invite
                    </Link>
                    <Link href={GAME_LINKS.start(game)} className={buttonClass("primary", "min-h-11 px-5")}>
                      Start game
                    </Link>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <Link href={links.games} className={buttonClass("quiet", "mt-3 -ml-3")}>
            View all games
          </Link>
        </section>
      ) : null}

      <section className="text-center">
        {/* The space is kept before the browser picks a line, so nothing moves. */}
        <div className="min-h-[1.2em] text-hero font-light">
          {welcome !== null ? (
            <motion.p key={welcome} variants={presets.fade} initial="hidden" animate="shown" className="text-balance">
              {welcomeLine(name, welcome)}
            </motion.p>
          ) : null}
        </div>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <ButtonLink variant="glass" href={links.createTeam}>
            Create a team
          </ButtonLink>
          <ButtonLink variant="glass" href={links.createGame}>
            Create a game
          </ButtonLink>
          <ButtonLink variant="glass" href={links.games}>
            View games
          </ButtonLink>
        </div>
      </section>

      {checklist ? (
        <section aria-labelledby="first-game" className="mx-auto mt-section max-w-[34rem]">
          <h2 id="first-game" className="text-title font-light">
            Your first game
          </h2>
          <ul className="mt-4">
            <Step done label="Account created" />
            <Step done={checklist.roster} label="Roster uploaded" href={links.createTeam} />
            <Step done={checklist.game} label="Create your first game" href={links.createGame} />
            <Step done={checklist.micCheck} label="Do a mic check" href={next ? GAME_LINKS.micCheck(next) : links.games} />
            <Step done={checklist.invite} label="Invite a booth partner" href={next ? GAME_LINKS.invite(next) : links.games} />
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="activity" className="mt-section">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <h2 id="activity" className="text-title font-light">
            Your activity
          </h2>
          {hasNoActivity(activity) ? null : <LineTabs options={PERIODS} value={period} onChange={setPeriod} label="Time period" />}
        </div>
        {hasNoActivity(activity) ? (
          <p className="mt-4 text-slate">Your numbers show up here once you&rsquo;ve made a team and a game.</p>
        ) : (
          <dl className="mt-block grid grid-cols-2 gap-x-12 gap-y-block md:grid-cols-4">
            {(lines ?? METRICS.map((metric) => ({ ...metric, total: null, points: null }))).map((line) => (
              <div key={line.key} className="flex flex-col">
                <dt className="order-2 mt-1 text-slate">{line.label}</dt>
                <dd className="order-1 min-h-[1.25em] text-heading font-light tabular-nums">{line.total?.toLocaleString("en-US")}</dd>
                <dd className="order-3 mt-3 h-10" aria-hidden="true">
                  {line.points ? <Sparkline points={line.points} width={180} height={40} /> : null}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </section>
    </MotionRoot>
  );
}

/** One checklist item: a quiet azure tick when done; a link to go do it when not. */
function Step({ done, label, href }: { done: boolean; label: string; href?: string }) {
  return (
    <li className="flex min-h-12 items-center gap-3">
      {done ? <Check aria-hidden="true" className="size-5 shrink-0 text-azure" /> : <Circle aria-hidden="true" className="size-5 shrink-0 text-edge" />}
      {done || !href ? (
        <span className={cn(done ? "text-slate" : "text-ink")}>
          {label}
          {done ? <span className="sr-only"> (done)</span> : null}
        </span>
      ) : (
        <Link href={href} className="text-ink underline-offset-4 hover:text-azure hover:underline">
          {label}
        </Link>
      )}
    </li>
  );
}
