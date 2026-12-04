import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { type BoardPlayer, type BoardTeam, byNumber, type OpenTile } from "./mockBoard";
import { Bio, CloseTile, LastName, NewestTag, StatCells, sayIt } from "./parts";

// Layout A, "Box board", after Jed's college and pro boards (one wide box per
// player): the teams side by side, each in two columns of boxes, starters
// first. A box has the big team-colored number, a small first name (or how
// to say it) over the big LAST name, and one stat line. An open box spans the
// team's width and six rows and shows the whole box: bio, notes, every
// stat, last game and the season-high footer. The other boxes
// close up into shorter rows to make room; nothing overlaps.

const COLS = 2;
const OPEN_ROWS = 6;

export function BoxBoard({ teams, open }: { teams: BoardTeam[]; open: OpenTile[] }) {
  return (
    <div className="grid h-full grid-cols-2 gap-2">
      {teams.map((team) => (
        <TeamBoxes key={team.key} team={team} open={open.find((t) => t.team === team.key) ?? null} />
      ))}
    </div>
  );
}

function TeamBoxes({ team, open }: { team: BoardTeam; open: OpenTile | null }) {
  const starters = team.players.filter((p) => p.starter).sort(byNumber);
  const bench = team.players.filter((p) => !p.starter).sort(byNumber);
  const players = [...starters, ...bench];
  const others = open ? players.length - 1 : players.length;
  const rows = Math.ceil(others / COLS) + (open ? OPEN_ROWS : 0);
  const compact = open != null;

  return (
    <section className="flex min-h-0 flex-col" aria-label={`${team.school} ${team.mascot}`}>
      <TeamBar team={team} />
      <div
        className="grid min-h-0 flex-1 grid-cols-2 gap-1 pt-1 [grid-auto-flow:row_dense]"
        style={{ gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` } as CSSProperties}
      >
        {players.map((p) =>
          open?.jersey === p.jersey ? (
            <OpenBox key={p.jersey} team={team} player={p} newest={open.newest} />
          ) : (
            <Box key={p.jersey} team={team} player={p} compact={compact} />
          ),
        )}
      </div>
    </section>
  );
}

function TeamBar({ team }: { team: BoardTeam }) {
  return (
    <h2 className="flex items-baseline gap-3 px-2 py-1" style={{ background: team.color, color: team.onColor }}>
      <span className="truncate text-title font-medium">
        {team.school} {team.mascot}
      </span>
      <span className="ml-auto text-body whitespace-nowrap tabular-nums">
        {team.record}, {team.streak}, {team.ppg} PPG
      </span>
    </h2>
  );
}

function Box({ team, player, compact }: { team: BoardTeam; player: BoardPlayer; compact: boolean }) {
  const say = sayIt(player, 20);
  return (
    <button
      type="button"
      className="grid min-h-0 grid-cols-[auto_minmax(0,1fr)] content-center items-center gap-x-2 overflow-hidden border border-rule bg-surface px-2 text-left hover:border-edge"
      aria-label={`Open ${player.first} ${player.last}`}
    >
      <span
        className={cn("min-w-[2.1ch] text-right leading-none font-medium tabular-nums", compact ? "text-heading" : "row-start-2 text-display")}
        style={{ color: team.textColor }}
      >
        {player.jersey}
      </span>
      {compact ? (
        <LastName player={player} max={26} className="min-w-0" />
      ) : (
        <>
          <span className={cn("col-span-2 truncate text-body leading-tight", say ? "" : "text-slate")} style={say ? { color: team.textColor } : undefined}>
            {say ?? player.first}
            {player.starter ? " *" : ""}
          </span>
          <LastName player={player} max={30} className="min-w-0" />
          <StatCells stats={player.lead.slice(0, 3)} className="col-span-2 h-[1.25em] gap-x-2 overflow-hidden" />
        </>
      )}
    </button>
  );
}

function OpenBox({ team, player, newest }: { team: BoardTeam; player: BoardPlayer; newest: boolean }) {
  return (
    <article
      className="col-span-2 flex min-h-0 flex-col overflow-hidden border-2 bg-surface"
      style={{ gridRow: `span ${OPEN_ROWS}`, borderColor: team.color }}
      aria-label={`${player.first} ${player.last}, open`}
    >
      <div className="flex items-center gap-2 py-0.5 pr-1 pl-2" style={{ background: team.tint }}>
        <span className="text-body">{player.first}</span>
        <Bio player={player} className="text-ink" />
        <span className="ml-auto" />
        {newest ? <NewestTag team={team} /> : null}
        <CloseTile player={player} />
      </div>
      <div className="flex items-center gap-3 px-2">
        <span className="text-hero leading-none font-medium tabular-nums" style={{ color: team.textColor }}>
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
      <div className="grid grid-cols-4 border-y border-rule px-2 py-0.5">
        {[...player.lead, ...player.more].map((s) => (
          <p key={s.label} className="flex items-baseline gap-1 text-body leading-snug">
            <span className="text-lead font-medium tabular-nums">{s.value}</span>
            <span className="text-slate">{s.label}</span>
          </p>
        ))}
      </div>
      <ul className="flex min-h-0 flex-1 flex-col flex-wrap content-start overflow-hidden py-0.5 text-body leading-snug [&>li]:w-full [&>li]:shrink-0 [&>li]:px-2">
        {player.facts.map((f) => (
          <li key={f}>* {f}</li>
        ))}
        <li>&gt; {player.lastGame}</li>
      </ul>
      <p className="truncate bg-page px-2 text-body text-slate">{player.seasonHigh}</p>
    </article>
  );
}
