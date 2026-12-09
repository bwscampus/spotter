import type { CSSProperties } from "react";
import { byNumber, fullName, type LivePlayer, type LiveTeam } from "@/lib/live/board";
import { cn } from "@/lib/utils";
import { Bio, CloseTile, LastName, NewestTag, NoPlayers, OpenFaceShell, RestFace, StatCells, Tile, wholeLines, type BoardProps } from "../parts";

// Layout A, "Box board", after Jed's college and pro boards (mockup:
// app/dev/styleguide/live-board/board/BoxBoard.tsx): the teams side by side,
// each in two columns of boxes, starters first. A box has the big
// team-colored number, a small first name (or how to say it) over the big
// LAST name, and one stat line. An open box spans the team's width and six
// rows and shows the whole box: bio, every stat and the notes. The other boxes
// close up into shorter rows to make room; nothing overlaps. Up to three
// boxes open at once (voice); with two or three open in one team each takes
// fewer rows (5, then 4), so the closed boxes keep a readable row.
//
// Opening is CSS only (TECH_RULES rules 1 and 2): the tile spans two columns
// and --open-span rows on data-open; with a box open the grid drops its row
// template and makes equal rows, as many as the boxes need (grid-auto-rows),
// and the other boxes go compact under the same `has` test: no first name, and
// the stat line only where it still fits (it wraps out of sight whole). A team
// of ten or fewer opens a box over five rows, which leaves that room.

const COLS = 2;

/** The team's grid rows at rest. With a box open the grid makes the rows itself. */
export function boxRows(count: number): number {
  return Math.ceil(count / COLS);
}

/** How to say it on a resting box, when the name is hard: the whole respelling if it fits, else its last word. */
export function sayIt(respelling: string | null, room = 20): string | null {
  if (!respelling) return null;
  if (respelling.length <= room) return respelling;
  const parts = respelling.split(" ");
  return parts[parts.length - 1];
}

export function BoxBoard({ away, home }: BoardProps) {
  // Basketball's home team sits on the right (answer 16).
  return (
    <div className="grid h-full grid-cols-2 gap-2">
      <TeamBoxes team={away} />
      <TeamBoxes team={home} />
    </div>
  );
}

function TeamBoxes({ team }: { team: LiveTeam }) {
  const starters = team.players.filter((p) => p.starter).sort(byNumber);
  const bench = team.players.filter((p) => !p.starter).sort(byNumber);
  const players = [...starters, ...bench];
  const rows = boxRows(players.length);

  return (
    <section className="flex min-h-0 flex-col" aria-label={fullName(team)}>
      <TeamBar team={team} />
      {players.length ? (
        <div
          className={cn(
            "group/boxes grid min-h-0 flex-1 grid-cols-2 gap-1 pt-1 [grid-auto-flow:row_dense] [grid-auto-rows:minmax(0,1fr)] [grid-template-rows:var(--rows-rest)] has-[[data-open]]:[grid-template-rows:none] has-[[data-open]~[data-open]]:[--open-span:5] has-[[data-open]~[data-open]~[data-open]]:[--open-span:4]",
            players.length <= 10 ? "[--open-span:5]" : "[--open-span:6]",
          )}
          style={{ "--rows-rest": `repeat(${rows}, minmax(0, 1fr))` } as CSSProperties}
        >
          {players.map((p) => (
            <Tile key={p.id} team={team} player={p} className="flex min-h-0 min-w-0 data-[open]:col-span-2 data-[open]:[grid-row:span_var(--open-span)]">
              <Box team={team} player={p} />
              <OpenBox team={team} player={p} />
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
    <h2 className="flex shrink-0 items-center gap-3 px-2 py-1" style={{ background: team.color, color: team.onColor }}>
      <span className="max-w-full shrink-0 truncate text-title font-medium">{fullName(team)}</span>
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

// "Compact" is every resting box of a team that has an open box.
const compactHidden = "group-has-[[data-open]]/boxes:hidden";

function Box({ team, player }: { team: LiveTeam; player: LivePlayer }) {
  const say = sayIt(player.respelling);
  return (
    <RestFace
      player={player}
      className="flex min-h-0 min-w-0 flex-1 flex-col flex-wrap content-start justify-center gap-x-4 overflow-hidden border border-rule bg-surface px-2 text-left hover:border-edge [&>*]:w-full"
    >
      <span className={cn("truncate text-body leading-tight", say ? "" : "text-slate", compactHidden)} style={say ? { color: team.textColor } : undefined}>
        {say ?? player.first}
        {player.starter ? " *" : ""}
      </span>
      <span className="flex min-w-0 items-center gap-x-2">
        <span
          className="min-w-[2.1ch] shrink-0 text-right text-display leading-none font-medium tabular-nums group-has-[[data-open]]/boxes:text-heading"
          style={{ color: team.textColor }}
        >
          {player.jersey}
        </span>
        <LastName player={player} max={30} className={cn("min-w-0 flex-1", compactHidden)} />
        <LastName player={player} max={26} className="hidden min-w-0 flex-1 group-has-[[data-open]]/boxes:block" />
      </span>
      {player.lead.length ? <StatCells stats={player.lead.slice(0, 3)} className="h-[1.25em] gap-x-2 overflow-hidden" /> : null}
    </RestFace>
  );
}

const rowsOf = <T,>(items: readonly T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));

function OpenBox({ team, player }: { team: LiveTeam; player: LivePlayer }) {
  const stats = [...player.lead, ...player.more];
  return (
    <OpenFaceShell
      player={player}
      className="flex min-h-0 min-w-0 flex-1 flex-col flex-wrap content-start gap-x-4 overflow-hidden border-2 bg-surface [&>*]:w-full"
      style={{ borderColor: team.color }}
    >
      <div className="flex shrink-0 items-center gap-2 py-0.5 pr-1 pl-2" style={{ background: team.tint }}>
        <span className="shrink-0 text-body">{player.first}</span>
        <Bio player={player} className="min-w-0 truncate text-ink" />
        <span className="ml-auto" />
        <NewestTag team={team} />
        <CloseTile player={player} />
      </div>
      <div className="flex shrink-0 items-center gap-3 px-2">
        <span className="shrink-0 text-hero leading-none font-medium tabular-nums" style={{ color: team.textColor }}>
          {player.jersey}
        </span>
        <div className="min-w-0 flex-1">
          <LastName player={player} max={48} />
          {player.respelling ? (
            <p className="truncate text-lead leading-tight" style={{ color: team.textColor }}>
              {player.respelling}
            </p>
          ) : null}
        </div>
      </div>
      {/* Each row of four is its own block, so a short tile drops its last rows whole and keeps the first (a two-tile team once lost every stat). */}
      {rowsOf(stats, 4).map((row, r) => (
        <dl key={r} className={cn("grid shrink-0 grid-cols-4 px-2", r === 0 && "border-t border-rule pt-0.5")}>
          {row.map((s, i) => (
            <div key={`${s.label}-${i}`} data-check="stat" className="flex min-w-0 items-baseline gap-1 text-body leading-snug">
              <dd className="text-lead leading-snug font-medium tabular-nums">{s.value}</dd>
              <dt className="truncate text-slate">{s.label}</dt>
            </div>
          ))}
        </dl>
      ))}
      {player.facts.length ? (
        <ul className={cn(wholeLines, "border-t border-rule py-0.5 text-body leading-snug [&>li]:px-2")}>
          {player.facts.map((f, i) => (
            <li key={i} data-check="fact" className="truncate">
              * {f}
            </li>
          ))}
        </ul>
      ) : null}
    </OpenFaceShell>
  );
}
