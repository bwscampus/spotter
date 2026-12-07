"use client";

import { ButtonLink } from "@/components/ds/Button";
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
  invite: string;
}

export function Recap({
  view,
  heard,
  links,
  onSaveScore,
  onTeach,
  onPronounce,
  onHard,
  openAtStart,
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
          <ButtonLink variant="quiet" href={links.invite}>
            Invite a partner for next game
          </ButtonLink>
        </div>
      </div>

      {onHard ? <OneQuestion className="mt-block" question="What were you trying to do that was hard?" onSend={onHard} /> : null}
    </main>
  );
}
