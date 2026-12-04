import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { type BoardPlayer, type BoardTeam, byNumber, type OpenTile } from "./mockBoard";
import { Bio, CloseTile, LastName, NewestTag, StatCells } from "./parts";

// Layout B, "Card grid", after Jed's football board photo: the teams stacked,
// each a row of starter cards over the bench cards, every card with a filled
// number circle, a first name over the big LAST name and a stat line (how to
// say a hard name shows once the card opens). A narrow
// number-order roster runs down the right, like the photo's. An open card
// takes two columns and three rows; the other cards drop their stat line and
// the rows close up to make room. Nothing overlaps.

const COLS = 5;

export function CardGrid({ teams, open }: { teams: BoardTeam[]; open: OpenTile[] }) {
  return (
    <div className="grid h-full grid-cols-[minmax(0,1fr)_11rem] gap-2 min-[1400px]:grid-cols-[minmax(0,1fr)_12rem]">
      <div className="grid min-h-0 grid-rows-2 gap-2">
        {teams.map((team) => (
          <TeamCards key={team.key} team={team} open={open.find((t) => t.team === team.key) ?? null} />
        ))}
      </div>
      <div className="grid min-h-0 grid-rows-2 gap-2">
        {teams.map((team) => (
          <NumberList key={team.key} team={team} />
        ))}
      </div>
    </div>
  );
}

function TeamCards({ team, open }: { team: BoardTeam; open: OpenTile | null }) {
  const starters = team.players.filter((p) => p.starter).sort(byNumber);
  const bench = team.players.filter((p) => !p.starter).sort(byNumber);
  const rows = open ? "repeat(4, minmax(0, 1fr))" : "minmax(0, 1.3fr) repeat(2, minmax(0, 1fr))";
  return (
    <section className="flex min-h-0 flex-col" aria-label={`${team.school} ${team.mascot}`}>
      <h2 className="flex items-baseline gap-3 px-2" style={{ background: team.color, color: team.onColor }}>
        <span className="truncate text-lead font-medium">
          {team.school} {team.mascot}
        </span>
        <span className="ml-auto text-body whitespace-nowrap tabular-nums">
          {team.record} ({team.league} league), {team.streak}, {team.ppg} PPG, {team.oppPpg} allowed
        </span>
      </h2>
      <div
        className="grid min-h-0 flex-1 gap-1 pt-1 [grid-auto-flow:row_dense]"
        style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))`, gridTemplateRows: rows } as CSSProperties}
      >
        {[...starters, ...bench].map((p) =>
          open?.jersey === p.jersey ? (
            <OpenCard key={p.jersey} team={team} player={p} newest={open.newest} />
          ) : (
            <Card key={p.jersey} team={team} player={p} big={!open && p.starter} quiet={open != null} />
          ),
        )}
      </div>
    </section>
  );
}

function NumberCircle({ team, jersey, size }: { team: BoardTeam; jersey: string; size: "sm" | "lg" }) {
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center rounded-full leading-none font-medium tabular-nums",
        size === "lg" ? "size-12 text-title" : "size-9 text-lead",
      )}
      style={{ background: team.color, color: team.onColor }}
    >
      {jersey}
    </span>
  );
}

function Card({ team, player, big, quiet }: { team: BoardTeam; player: BoardPlayer; big: boolean; quiet: boolean }) {
  return (
    <button
      type="button"
      className="flex min-h-0 min-w-0 flex-col justify-center overflow-hidden border border-rule bg-surface px-1.5 text-left hover:border-edge"
      aria-label={`Open ${player.first} ${player.last}`}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        <NumberCircle team={team} jersey={player.jersey} size={big ? "lg" : "sm"} />
        <span className="truncate text-body leading-tight text-slate">{player.first}</span>
      </span>
      <LastName player={player} max={big ? 32 : 26} />
      {quiet ? null : <StatCells stats={player.lead.slice(0, big ? 2 : 1)} className="h-[1.25em] gap-x-2 overflow-hidden" />}
    </button>
  );
}

function OpenCard({ team, player, newest }: { team: BoardTeam; player: BoardPlayer; newest: boolean }) {
  return (
    <article
      className="col-span-2 row-span-3 flex min-h-0 min-w-0 flex-col overflow-hidden border-2 bg-surface"
      style={{ borderColor: team.color }}
      aria-label={`${player.first} ${player.last}, open`}
    >
      <div className="flex shrink-0 items-center gap-2 px-1.5 pt-1">
        <NumberCircle team={team} jersey={player.jersey} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="flex items-baseline gap-2 text-body leading-tight">
            {player.first} <Bio player={player} />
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
      <StatCells stats={[...player.lead, ...player.more]} className="shrink-0 border-y border-rule px-1.5 py-0.5" />
      <ul className="flex min-h-0 flex-1 flex-col flex-wrap content-start overflow-hidden text-body leading-snug [&>li]:w-full [&>li]:shrink-0 [&>li]:px-1.5">
        {player.facts.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      {newest ? (
        <div className="flex shrink-0">
          <NewestTag team={team} />
        </div>
      ) : null}
    </article>
  );
}

/** The roster in strict number order, like the list down the side of Jed's football board. */
function NumberList({ team }: { team: BoardTeam }) {
  const players = [...team.players].sort(byNumber);
  return (
    <ol className="flex min-h-0 flex-col overflow-hidden border border-rule bg-surface" aria-label={`${team.mascot} by number`}>
      {players.map((p) => (
        <li key={p.jersey} className="flex min-h-0 flex-1 items-center gap-2 border-b border-rule/60 px-2 text-body leading-none last:border-b-0">
          <span className="w-[2.2ch] text-right font-medium tabular-nums" style={{ color: team.textColor }}>
            {p.jersey}
          </span>
          <span className="truncate">{p.last}</span>
        </li>
      ))}
    </ol>
  );
}
