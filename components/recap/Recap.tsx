"use client";

import { useState } from "react";
import { Button, ButtonLink } from "@/components/ds/Button";
import { downloadFrom } from "@/lib/saveFile";
import { MotionRoot } from "@/components/ds/MotionRoot";
import { useTimeZone } from "@/components/games/GamesList";
import { whenLabel } from "@/lib/games";
import { droppedLine, playerName, type RecapPlayer, type RecapView } from "@/lib/recap/view";
import { OneQuestion } from "@/components/feedback/OneQuestion";
import { MissedList } from "./MissedList";
import { ScoreLines } from "./ScoreLines";

// The Post-Game Screen (SPEC; Jed, Dec 5): the final score if the announcer
// types it, tiles shown, the names said most, the names missed with Fix
// pronunciation, then one big button and two small links. No rating and no
// feedback box: the spec's one optional question ("What were you trying to do
// that was hard?") is a single line under the links (Claude's call, Dec 6). The
// page hands it data and what each action does, so the styleguide draws the
// same screen with made-up names.

export interface RecapLinks {
  next: string;
  /** Null when the game can't print: its teams are gone. */
  print: string | null;
  /** The next game's invite, or null when none is scheduled (Jed, Dec 7: every button leads to what it says). */
  invite: string | null;
}

/**
 * The game log (Jed, Dec 6: a spreadsheet): `players`, one row per player
 * from the counts End game saved, from any laptop; `heard`, what the mic heard
 * line by line, built from this browser's own log, or null on a laptop that
 * didn't call the game.
 */
export interface RecapDownloads {
  players: string;
  heard: (() => void) | null;
}

/** True on any laptop: the one that called the game when the mic heard nothing, and every other one. */
export const HEARD_ELSEWHERE = "No record of what the mic heard is on this laptop. It's kept only on the laptop that called the game.";

export function Recap({
  view,
  heard,
  links,
  onSaveScore,
  onTeach,
  onPronounce,
  onHard,
  openAtStart,
  downloads,
}: {
  view: RecapView;
  heard: Readonly<Record<string, string>>;
  links: RecapLinks;
  onSaveScore: (first: number | null, second: number | null) => Promise<boolean>;
  onTeach: (player: RecapPlayer, heard: string) => Promise<boolean>;
  onPronounce: (player: RecapPlayer, pronunciation: string) => Promise<boolean>;
  /** "What were you trying to do that was hard?" (SPEC, Usage Analytics). */
  onHard?: (answer: string) => Promise<boolean>;
  openAtStart?: string;
  /** Null for a game from before recaps were saved: there's nothing to download. */
  downloads?: RecapDownloads | null;
}) {
  const timeZone = useTimeZone();
  return (
    <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-block pb-block">
      {/* What happened on the left, the score on the right; they stack when there's no room. */}
      <div className="flex flex-wrap items-start justify-between gap-x-14 gap-y-6">
        <div>
          <h1 className="text-hero font-light text-balance">Game over</h1>
          {/* Blank until the browser gives its time zone, as on Games. */}
          <p className="mt-1 min-h-7 text-slate">{timeZone ? whenLabel(view, timeZone) : null}</p>
          {view.saved ? (
            <p className="mt-1 text-lead">
              <span className="tabular-nums">{view.tiles.toLocaleString("en-US")}</span> {view.tiles === 1 ? "tile" : "tiles"} shown
            </p>
          ) : null}
        </div>
        <div className="pt-3">
          <ScoreLines teams={view.teams} joiner={view.joiner} onSave={onSaveScore} />
        </div>
      </div>

      {view.saved ? (
        <div className="mt-8 grid gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
          <section aria-labelledby="recap-said">
            <h2 id="recap-said" className="text-title font-light">
              Names said most
            </h2>
            {view.said.length === 0 ? (
              <p className="mt-3 text-slate">No names heard this game.</p>
            ) : (
              <ol className="mt-2">
                {view.said.map(({ player, count }) => (
                  <li key={player.id} className="flex min-h-12 items-center gap-3 border-b border-rule">
                    <span className="min-w-0 flex-1">
                      {playerName(player)} <span className="text-slate">{player.team}</span>
                    </span>
                    <span className="tabular-nums">{count}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section aria-labelledby="recap-missed">
            <h2 id="recap-missed" className="text-title font-light">
              Missed or unsure
            </h2>
            <MotionRoot>
              <MissedList rows={view.missed} heard={heard} onTeach={onTeach} onPronounce={onPronounce} openAtStart={openAtStart} />
            </MotionRoot>
          </section>
        </div>
      ) : (
        <p className="mt-block text-lead text-slate">No recap was saved for this game.</p>
      )}

      {view.dropped.map((dropped) => (
        <p key={dropped.team} className="mt-4 text-slate">
          {droppedLine(dropped)}
        </p>
      ))}

      <div className="mt-6">
        <ButtonLink href={links.next} className="min-h-16 px-10 text-lead">
          Set up your next game
        </ButtonLink>
        <div className="mt-2 -ml-3 flex flex-wrap gap-x-4">
          {links.print ? (
            <ButtonLink variant="quiet" href={links.print}>
              Print board
            </ButtonLink>
          ) : null}
          {links.invite ? (
            <ButtonLink variant="quiet" href={links.invite}>
              Invite a partner for next game
            </ButtonLink>
          ) : null}
        </div>
        {downloads ? <GameLog downloads={downloads} /> : null}
      </div>

      {onHard ? <OneQuestion className="mt-block" question="What were you trying to do that was hard?" onSend={onHard} /> : null}
    </main>
  );
}

/** The game log's two spreadsheets. The players file is fetched first, so an error page is never saved as the file. */
function GameLog({ downloads }: { downloads: RecapDownloads }) {
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <div className="mt-6 border-t border-rule pt-4">
      <h2 className="text-title font-light">Game log</h2>
      <div className="mt-1 -ml-3 flex flex-wrap items-baseline gap-x-4">
        <a
          className="px-3 text-azure underline-offset-4 hover:underline"
          href={downloads.players}
          download
          aria-disabled={busy || undefined}
          onClick={(event) => {
            event.preventDefault();
            if (busy) return;
            setBusy(true);
            setFailed(false);
            void downloadFrom(downloads.players, "statcast-players.csv").then((ok) => {
              setBusy(false);
              setFailed(!ok);
            });
          }}
        >
          Download players (spreadsheet)
        </a>
        {downloads.heard ? (
          <Button variant="quiet" onClick={downloads.heard}>
            Download what the mic heard (spreadsheet)
          </Button>
        ) : (
          <span className="px-3 text-slate">{HEARD_ELSEWHERE}</span>
        )}
      </div>
      {failed ? (
        <p role="alert" className="mt-2 text-danger">
          The spreadsheet didn&apos;t download. Check your connection, or sign in again, and try again.
        </p>
      ) : null}
    </div>
  );
}
