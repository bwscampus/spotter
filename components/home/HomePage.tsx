"use client";

import { Check, Circle } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { ButtonLink, buttonClass } from "@/components/ds/Button";
import { MotionRoot } from "@/components/ds/MotionRoot";
import { FoundingNotice } from "@/components/founding/FoundingNotice";
import { GameButtons, LiveNow } from "@/components/games/GameButtons";
import { When, useTimeZone } from "@/components/games/GamesList";
import { GAME_LINKS } from "@/lib/gameLinks";
import { matchup, whenLabel, type GameRow } from "@/lib/games";
import { presets } from "@/lib/motion/presets";
import { cn } from "@/lib/utils";
import { newWelcomeLine, nextWelcomeIndex, welcomeLine } from "@/lib/welcome";

// =============================================================================
// Home (SPEC, Home Screen "Home" and the first-game checklist; Jed, Dec 2 and
// 30), top to bottom: a live game with Resume, the next three scheduled games
// with the buttons they have on Games, a welcome line that changes each visit,
// Add a team / View games, and the first-game checklist until a game has been
// called. Create a game shows only while there's no game: the header has it.
// A phone can't build or call a game, so there the one blue button is Send to
// my laptop.
// =============================================================================

export interface Checklist {
  roster: boolean;
  game: boolean;
  invite: boolean;
}

export interface HomeLinks {
  addTeam: string;
  createGame: string;
  games: string;
  sendToLaptop: string;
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
  live = [],
  upcoming,
  checklist,
  links,
  now,
  founding = false,
}: {
  name: string | null;
  /** Games started and not ended, newest first (at most three are shown). */
  live?: GameRow[];
  /** The next scheduled games, soonest first, a late one included (at most three are shown). */
  upcoming: GameRow[];
  /** Null once a game has been called: the checklist is done with. */
  checklist: Checklist | null;
  links: HomeLinks;
  /** The time the page was drawn, the same on the server and in the browser. */
  now: number;
  /** A card code was used in the last few days: the one-time confirmation shows (Jed, Dec 7). */
  founding?: boolean;
}) {
  const timeZone = useTimeZone();
  const welcome = useSyncExternalStore(subscribeNever, pickWelcome, () => null);
  const games = upcoming.slice(0, 3);
  const next = games[0];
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

      {founding ? <FoundingNotice /> : null}

      {/* A phone can't build or call a game, so its one blue button sends it to a laptop. A plain link: every press loads the page and asks for its email. */}
      <div className="mb-block laptop:hidden">
        <p className="mb-3">Games are called on a laptop, in Chrome or Edge.</p>
        <a href={links.sendToLaptop} className={buttonClass("primary", "w-full")}>
          Send to my laptop
        </a>
      </div>

      <LiveNow games={live.slice(0, 3)} links={GAME_LINKS} className="mb-section" />

      {games.length > 0 ? (
        <section aria-labelledby="upcoming" className="mb-section">
          <h2 id="upcoming" className="text-title font-light">
            {games.length === 1 ? "Your next game" : "Your next games"}
          </h2>
          <ul className="mt-4 border-t border-rule">
            {games.map((game) => (
              <li key={game.id} className="group relative grid grid-cols-[9rem_1fr] gap-x-6 border-b border-rule py-3 max-md:grid-cols-1">
                <When label={timeZone ? whenLabel(game, timeZone) : null} />
                <div>
                  {/* The link covers the row, so a click opens the game to change it; the buttons sit above it. */}
                  <Link
                    href={GAME_LINKS.edit(game)}
                    className="block min-h-12 content-center text-lead after:absolute after:inset-0 after:content-[''] focus-visible:outline-none group-has-[:focus-visible]:underline"
                  >
                    {matchup(game)}
                  </Link>
                  <GameButtons game={game} links={GAME_LINKS} now={now} timeZone={timeZone} className="mt-2" />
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
          {checklist ? (
            // Until a first game is called: one plain greeting, true of an account with nothing in it yet (Jed, Dec 30).
            <p className="text-balance">{newWelcomeLine(name)}</p>
          ) : welcome !== null ? (
            <motion.p key={welcome} variants={presets.fade} initial="hidden" animate="shown" className="text-balance">
              {welcomeLine(name, welcome)}
            </motion.p>
          ) : null}
        </div>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <ButtonLink variant="glass" href={links.addTeam} className="phone:hidden">
            Add a team
          </ButtonLink>
          {games.length + live.length === 0 ? (
            <ButtonLink variant="glass" href={links.createGame} className="phone:hidden">
              Create a game
            </ButtonLink>
          ) : null}
          <ButtonLink variant="glass" href={links.games}>
            View games
          </ButtonLink>
        </div>
      </section>

      {checklist ? (
        <section aria-labelledby="first-game" className="mx-auto mt-section max-w-[34rem] phone:hidden">
          <h2 id="first-game" className="text-title font-light">
            Your first game
          </h2>
          <ul className="mt-4">
            <Step done label="Account created" />
            <Step done={checklist.roster} label={checklist.roster ? "Roster uploaded" : "Add a team"} href={links.addTeam} />
            <Step done={checklist.game} label="Schedule your first game" href={links.createGame} />
            {/* An invite is for a game, so it waits for one (Jed, Dec 30). */}
            <Step
              done={checklist.invite}
              label="Invite a booth partner"
              href={next ? GAME_LINKS.invite(next) : checklist.game ? links.games : undefined}
              waiting="Once you have a game"
            />
          </ul>
        </section>
      ) : null}
    </MotionRoot>
  );
}

/** One checklist item: a quiet azure tick when done; a link to go do it when not. `waiting`: why there's no link yet. */
function Step({ done, label, href, waiting }: { done: boolean; label: string; href?: string; waiting?: string }) {
  return (
    <li className="flex min-h-12 items-center gap-3">
      {done ? <Check aria-hidden="true" className="size-5 shrink-0 text-azure" /> : <Circle aria-hidden="true" className="size-5 shrink-0 text-edge" />}
      {done || !href ? (
        <span className={cn(done ? "text-slate" : "text-ink")}>
          {label}
          {done ? <span className="sr-only"> (done)</span> : waiting ? <span className="block text-slate">{waiting}</span> : null}
        </span>
      ) : (
        <Link href={href} className="text-ink underline-offset-4 hover:text-azure hover:underline">
          {label}
        </Link>
      )}
    </li>
  );
}
