import type { CSSProperties } from "react";
import { byNumber, fullName, type LivePlayer, type LiveTeam } from "@/lib/live/board";
import { cn } from "@/lib/utils";
import { Bio, CloseTile, LastName, NewestTag, NoPlayers, OpenFaceShell, RestFace, StatCells, Tile, type BoardProps } from "../parts";

// Layout B, "Card grid", after Jed's football board photo (mockup:
// app/dev/styleguide/live-board/board/CardGrid.tsx): the teams stacked, each
// a row of starter cards over the bench cards, every card with a filled
// number circle, a first name over the big LAST name and a stat line (how to
// say a hard name shows once the card opens). A narrow number-order roster
// runs down the right, like the photo's. An open card takes two columns and
// three rows; the other cards drop their stat line and the rows close up to
// make room. Nothing overlaps.
//
// Opening is CSS only (TECH_RULES rules 1 and 2). Each card carries, inline,
// the grid area it takes when open (worked out at render, cardOpenArea), and
// the grid carries both row templates; data-open and `has` pick between them.

const COLS = 5;
const OPEN_COLS = 2;
const OPEN_ROWS = 3;

const repeatRows = (n: number, fr: string) => (n > 0 ? `repeat(${n}, minmax(0, ${fr}))` : "");

/** The team's rows: at rest the starters' taller rows over the bench's, and with one card open, evenly. */
export function cardRows(starters: number, bench: number): { rest: string; open: string; openCount: number } {
  const openCount = cardOpenRowCount(starters + bench);
  return {
    rest: [repeatRows(Math.ceil(starters / COLS), "1.3fr"), repeatRows(Math.ceil(bench / COLS), "1fr")].filter(Boolean).join(" "),
    open: repeatRows(openCount, "1fr"),
    openCount,
  };
}

/** How many rows a team of `count` cards needs with one open (it takes OPEN_COLS × OPEN_ROWS cells). */
export function cardOpenRowCount(count: number): number {
  return Math.max(OPEN_ROWS, Math.ceil((count - 1 + OPEN_COLS * OPEN_ROWS) / COLS));
}

/**
 * Where card `index` of `count` sits when open: as near its resting place as
 * the grid allows (its row and column, pulled up or left so the whole open
 * card fits). Placed explicitly, the other cards flow around it with no
 * holes, so the open rows always hold everyone.
 */
export function cardOpenArea(index: number, count: number): string {
  const rows = cardOpenRowCount(count);
  const row = Math.min(Math.floor(index / COLS), rows - OPEN_ROWS);
  const col = Math.min(index % COLS, COLS - OPEN_COLS);
  return `${row + 1} / ${col + 1} / span ${OPEN_ROWS} / span ${OPEN_COLS}`;
}

export function CardGrid({ away, home }: BoardProps) {
  // Stacked: the away team on top, home below (home sits right or last).
  return (
    <div className="grid h-full grid-cols-[minmax(0,1fr)_11rem] gap-2 min-[1400px]:grid-cols-[minmax(0,1fr)_12rem]">
      <div className="grid min-h-0 grid-rows-2 gap-2">
        <TeamCards team={away} />
        <TeamCards team={home} />
      </div>
      <div className="grid min-h-0 grid-rows-2 gap-2">
        <NumberList team={away} />
        <NumberList team={home} />
      </div>
    </div>
  );
}

function TeamCards({ team }: { team: LiveTeam }) {
  const starters = team.players.filter((p) => p.starter).sort(byNumber);
  const bench = team.players.filter((p) => !p.starter).sort(byNumber);
  const players = [...starters, ...bench];
  const rows = cardRows(starters.length, bench.length);
  // At rest the bench starts its own row under the starters; with a card open everyone flows.
  const benchBreak = starters.length % COLS !== 0 ? starters.length : -1;

  return (
    <section className="flex min-h-0 flex-col" aria-label={fullName(team)}>
      <TeamBar team={team} />
      {players.length ? (
        <div
          className="group/cards grid min-h-0 flex-1 grid-cols-5 gap-1 pt-1 [grid-auto-flow:row_dense] [grid-template-rows:var(--rows-rest)] has-[[data-open]]:[grid-template-rows:var(--rows-open)]"
          style={{ "--rows-rest": rows.rest, "--rows-open": rows.open } as CSSProperties}
        >
          {players.map((p, i) => (
            <Tile
              key={p.id}
              team={team}
              player={p}
              className={cn(
                "flex min-h-0 min-w-0 data-[open]:[grid-area:var(--open-area)]!",
                i === benchBreak && "col-start-1 group-has-[[data-open]]/cards:col-start-auto",
              )}
              style={{ "--open-area": cardOpenArea(i, players.length) } as CSSProperties}
            >
              <Card team={team} player={p} />
              <OpenCard team={team} player={p} />
            </Tile>
          ))}
        </div>
      ) : (
        <NoPlayers team={team} />
      )}
    </section>
  );
}

/** The team's name, and as much of its record and numbers as fits on the bar's one line; the rest is left out whole. */
function TeamBar({ team }: { team: LiveTeam }) {
  const items = [team.record, team.streak, ...team.numbers.map((n) => `${n.value} ${n.label}`)].filter((s): s is string => Boolean(s));
  return (
    <h2 className="flex shrink-0 items-center gap-3 px-2" style={{ background: team.color, color: team.onColor }}>
      <span className="max-w-full shrink-0 truncate text-lead font-medium">{fullName(team)}</span>
      {items.length ? (
        <span className="ml-auto flex h-[1.6em] min-w-0 flex-wrap justify-end gap-x-3 overflow-hidden text-body leading-[1.6em] whitespace-nowrap tabular-nums">
          {items.map((item, i) => (
            <span key={i}>{item}</span>
          ))}
        </span>
      ) : null}
    </h2>
  );
}

function NumberCircle({ team, player, className }: { team: LiveTeam; player: LivePlayer; className?: string }) {
  return (
    <span
      className={cn("grid size-9 shrink-0 place-items-center rounded-full text-lead leading-none font-medium tabular-nums", className)}
      style={{ background: team.color, color: team.onColor }}
    >
      {player.jersey}
    </span>
  );
}

// "Quiet" is every resting card of a team that has an open card.
const quietHidden = "group-has-[[data-open]]/cards:hidden";

function Card({ team, player }: { team: LiveTeam; player: LivePlayer }) {
  // A starter's card is the big one, until a card opens and every card goes quiet.
  const big = player.starter;
  return (
    <RestFace
      player={player}
      className="flex min-h-0 min-w-0 flex-1 flex-col flex-wrap content-start justify-center gap-x-4 overflow-hidden border border-rule bg-surface px-1.5 text-left hover:border-edge [&>*]:w-full"
    >
      <span className="flex min-w-0 items-center gap-1.5">
        <NumberCircle
          team={team}
          player={player}
          className={big ? "size-12 text-title group-has-[[data-open]]/cards:size-9 group-has-[[data-open]]/cards:text-lead" : undefined}
        />
        <span className="truncate text-body leading-tight text-slate">{player.first}</span>
      </span>
      {big ? (
        <>
          <LastName player={player} max={32} className={quietHidden} />
          <LastName player={player} max={26} className="hidden group-has-[[data-open]]/cards:block" />
        </>
      ) : (
        <LastName player={player} max={26} />
      )}
      {player.lead.length ? <StatCells stats={player.lead.slice(0, big ? 2 : 1)} className={cn("h-[1.25em] gap-x-2 overflow-hidden", quietHidden)} /> : null}
    </RestFace>
  );
}

function OpenCard({ team, player }: { team: LiveTeam; player: LivePlayer }) {
  const stats = [...player.lead, ...player.more];
  return (
    <OpenFaceShell
      player={player}
      className="flex min-h-0 min-w-0 flex-1 flex-col flex-wrap content-start gap-x-4 overflow-hidden border-2 bg-surface [&>*]:w-full"
      style={{ borderColor: team.color }}
    >
      <div className="flex shrink-0 items-center gap-2 px-1.5 pt-1">
        <NumberCircle team={team} player={player} className="size-12 text-title" />
        <div className="min-w-0 flex-1">
          <p className="flex items-baseline gap-2 overflow-hidden text-body leading-tight">
            {player.first} <Bio player={player} className="min-w-0 truncate" />
          </p>
          <LastName player={player} max={40} />
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1 self-start">
          <CloseTile player={player} />
        </div>
      </div>
      {player.respelling ? (
        <p className="shrink-0 truncate px-1.5 text-lead leading-tight" style={{ color: team.textColor }}>
          {player.respelling}
        </p>
      ) : null}
      {stats.length ? <StatCells stats={stats} className="shrink-0 border-y border-rule px-1.5 py-0.5" /> : null}
      {player.facts.length ? (
        <ul className="flex min-h-0 flex-1 flex-col flex-wrap content-start overflow-hidden text-body leading-snug [&>li]:w-full [&>li]:shrink-0 [&>li]:px-1.5">
          {player.facts.map((f, i) => (
            <li key={i} className="truncate">
              {f}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex shrink-0">
        <NewestTag team={team} />
      </div>
    </OpenFaceShell>
  );
}

/** The roster in strict number order, like the list down the side of Jed's football board. Names that don't fit are left out whole. */
function NumberList({ team }: { team: LiveTeam }) {
  const players = [...team.players].sort(byNumber);
  return (
    <ol
      className="flex min-h-0 flex-col flex-wrap content-start overflow-hidden border border-rule bg-surface [&>li]:w-full"
      aria-label={`${team.mascot || team.school} by number`}
    >
      {players.map((p) => (
        <li key={p.id} className="flex min-h-7 flex-1 items-center gap-2 border-b border-rule/60 px-2 text-body leading-none last:border-b-0">
          <span className="w-[2.2ch] text-right font-medium tabular-nums" style={{ color: team.textColor }}>
            {p.jersey}
          </span>
          <span className="truncate">{p.last}</span>
        </li>
      ))}
    </ol>
  );
}
