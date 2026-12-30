"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type MouseEvent } from "react";
import { ButtonLink, buttonClass } from "@/components/ds/Button";
import { StartQuestion } from "@/components/game/StartQuestion";
import { isGameDay, matchup, startQuestion, type GameRow } from "@/lib/games";
import { cn } from "@/lib/utils";

// =============================================================================
// A game's buttons, the same on Home and on Games (Jed, Dec 30): Test board,
// Edit, Invite, Print and Start game on a scheduled one, Resume on a live one.
// Start game is blue on the game's own day only. On any other day it asks
// first, under the row: "This game is Tuesday. Start it now?" A phone is for
// looking around, so there only Test board and Invite show.
// =============================================================================

export interface GameLinks {
  /** A click on a scheduled row, and its Edit: Create Game, filled in, to change it. */
  edit: (game: GameRow) => string;
  testBoard: (game: GameRow) => string;
  invite: (game: GameRow) => string;
  /** A scheduled game's Print (Jed, Dec 6): its board or partner sheet on paper. */
  print: (game: GameRow) => string;
  start: (game: GameRow) => string;
  /** Start game once the question has been answered. */
  startAnyway: (game: GameRow) => string;
  /** A live game's Resume: its live screen. */
  resume: (game: GameRow) => string;
  /** A click on a completed row: its recap, where the score can be added or changed (Jed, Dec 5). */
  recap: (game: GameRow) => string;
}

const small = "min-h-11 px-5";
/** A laptop's job: not offered on a phone (Jed, Dec 30). */
const laptop = "max-md:hidden";

export function GameButtons({
  game,
  links,
  now,
  timeZone,
  className,
}: {
  game: GameRow;
  links: GameLinks;
  /** The time the page was drawn, the same on the server and in the browser. */
  now: number;
  /** The browser's time zone; undefined on the server, where no game's day is known yet. */
  timeZone: string | undefined;
  className?: string;
}) {
  const router = useRouter();
  const [question, setQuestion] = useState<string | null>(null);
  const today = timeZone !== undefined && isGameDay(game, now, timeZone);

  // A team deleted since: nothing to open, print or start until another is picked.
  const gone = !game.home.id || !game.away.id;

  // A page left open overnight has an old `now`, so the press looks at the clock.
  const onStart = (event: MouseEvent) => {
    const ask = startQuestion(game, Date.now(), timeZone);
    if (!ask) return;
    event.preventDefault();
    setQuestion(ask);
  };

  if (gone)
    return (
      <div className={cn("relative z-10", className)}>
        <p className="text-warning">One of its teams was deleted.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Link href={links.edit(game)} className={buttonClass("primary", cn(small, laptop))}>
            Pick another team
          </Link>
          <Link href={links.invite(game)} className={buttonClass("glass", small)}>
            Invite
          </Link>
        </div>
      </div>
    );
  return (
    <div className={cn("relative z-10", className)}>
      <div className="flex flex-wrap gap-2">
        <Link href={links.testBoard(game)} className={buttonClass("glass", small)}>
          Test board
        </Link>
        <Link href={links.edit(game)} className={buttonClass("glass", cn(small, laptop))} aria-label={`Edit ${matchup(game)}`}>
          Edit
        </Link>
        <Link href={links.invite(game)} className={buttonClass("glass", small)}>
          Invite
        </Link>
        <Link href={links.print(game)} className={buttonClass("glass", cn(small, laptop))}>
          Print
        </Link>
        <Link href={links.start(game)} onClick={onStart} className={buttonClass(today ? "primary" : "glass", cn(small, laptop))}>
          Start game
        </Link>
      </div>
      <StartQuestion question={question} onYes={() => router.push(links.startAnyway(game))} onNo={() => setQuestion(null)} className="mt-3" />
    </div>
  );
}

/** "Live now": every game that's started and not ended, each with Resume (Jed, Dec 3), so a closed tab never loses one. */
export function LiveNow({ games, links, className }: { games: readonly GameRow[]; links: Pick<GameLinks, "resume">; className?: string }) {
  if (games.length === 0) return null;
  return (
    <section aria-labelledby="live-games" className={className}>
      <h2 id="live-games" className="text-title font-light">
        Live now
      </h2>
      <ul className="mt-4 border-t border-edge">
        {games.map((game) => (
          <li key={game.id} className="flex flex-wrap items-center justify-between gap-4 border-b border-rule py-3">
            <span className="text-lead">{matchup(game)}</span>
            <ButtonLink href={links.resume(game)} className={cn("min-h-12 px-8 text-lead", laptop)} aria-label={`Resume ${matchup(game)}`}>
              Resume
            </ButtonLink>
          </li>
        ))}
      </ul>
    </section>
  );
}
