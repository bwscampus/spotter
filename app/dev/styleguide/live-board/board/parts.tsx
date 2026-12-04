import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { type BoardPlayer, type BoardTeam, nameSize } from "./mockBoard";

// Pieces the three layouts share: the big last name sized to its box, the
// stat cells, the open tile's close button and the "newest" mark.

/** The LAST name as big as its box allows (container units), never under 18px unless a board says so. */
export function LastName({ player, max, min, className }: { player: BoardPlayer; max: number; min?: number; className?: string }) {
  return (
    <span className={cn("block [container-type:inline-size]", className)}>
      <span className="block truncate leading-[1.05] font-medium tracking-[-0.01em] uppercase" style={{ fontSize: nameSize(player.last, max, min) }}>
        {player.last}
      </span>
    </span>
  );
}

/** How to say it, when the name is hard: the last-name part if the whole is long. */
export function sayIt(player: BoardPlayer, room = 16): string | null {
  const r = player.respelling;
  if (!r) return null;
  if (r.length <= room) return r;
  const parts = r.split(" ");
  return parts[parts.length - 1];
}

/** Stat cells: the value big enough to read, the label quieter beside it. */
export function StatCells({ stats, className }: { stats: { label: string; value: string }[]; className?: string }) {
  return (
    <dl className={cn("flex flex-wrap gap-x-3 text-body leading-tight", className)}>
      {stats.map((s) => (
        <div key={s.label} className="flex items-baseline gap-1">
          <dd className="font-medium tabular-nums">{s.value}</dd>
          <dt className="text-slate">{s.label}</dt>
        </div>
      ))}
    </dl>
  );
}

export function CloseTile({ player }: { player: BoardPlayer }) {
  return (
    <button
      type="button"
      aria-label={`Close ${player.first} ${player.last}`}
      className="grid size-10 shrink-0 place-items-center rounded-pill border border-edge bg-surface text-title leading-none text-ink hover:bg-page"
    >
      ×
    </button>
  );
}

/** The newest open tile, the one Esc closes. */
export function NewestTag({ team }: { team: BoardTeam }) {
  return (
    <span className="shrink-0 px-2 text-body font-medium whitespace-nowrap" style={{ background: team.color, color: team.onColor }}>
      Newest: Esc closes
    </span>
  );
}

/** Position, grade, height and weight on one line. */
export function Bio({ player, className }: { player: BoardPlayer; className?: string }) {
  return (
    <span className={cn("text-body whitespace-nowrap text-slate", className)}>
      {player.position} {player.grade} {player.height} {player.weight}
    </span>
  );
}

/** A player's number block: filled in the team color for a starter, outlined for a backup (Jed's spotting board). */
export function NumberBlock({ team, player, className }: { team: BoardTeam; player: BoardPlayer; className?: string }) {
  return (
    <span
      className={cn("grid shrink-0 place-items-center px-1 leading-none font-medium tabular-nums", className)}
      style={player.starter ? { background: team.color, color: team.onColor } : { color: team.textColor, boxShadow: `inset 0 0 0 2px ${team.color}` }}
    >
      {player.jersey}
    </span>
  );
}

/** A resting player: number block, slot and first name on one line, the LAST name across the whole chip, then the lead stats if asked. */
export function Chip({
  team,
  player,
  stats = 0,
  isOpen = false,
  label,
  minName,
  maxName = 26,
  className,
  style,
}: {
  team: BoardTeam;
  player: BoardPlayer;
  stats?: number;
  isOpen?: boolean;
  label?: string;
  /** The smallest the LAST name may get; 18px unless a board was allowed less. */
  minName?: number;
  /** The largest the LAST name may get. */
  maxName?: number;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <button
      type="button"
      aria-label={`Open ${player.first} ${player.last}`}
      className={cn(
        "flex min-h-0 min-w-0 flex-col flex-wrap content-start justify-center gap-x-4 overflow-hidden border border-rule bg-surface px-1 text-left hover:border-edge [&>*]:w-full",
        isOpen && "border-2",
        className,
      )}
      style={{ ...style, ...(isOpen ? { background: team.tint, borderColor: team.color } : null) }}
    >
      <span className="flex min-w-0 items-center gap-1.5 text-body leading-tight">
        <NumberBlock team={team} player={player} className="h-8 min-w-8 text-lead" />
        {label ? (
          <span className="font-medium" style={{ color: team.textColor }}>
            {label}
          </span>
        ) : null}
        <span className="truncate text-slate">{player.first}</span>
      </span>
      <LastName player={player} max={maxName} min={minName} />
      {stats ? <StatCells stats={player.lead.slice(0, stats)} className="h-[1.25em] gap-x-2 overflow-hidden" /> : null}
    </button>
  );
}

/** An open player: everything a board box carries, filling the space it's given. Lines that don't fit are left out whole. */
export function OpenFace({ team, player, newest, className }: { team: BoardTeam; player: BoardPlayer; newest: boolean; className?: string }) {
  return (
    <article
      className={cn("flex min-h-0 min-w-0 flex-col flex-wrap content-start gap-x-4 overflow-hidden border-2 bg-surface [&>*]:w-full", className)}
      style={{ borderColor: team.color }}
      aria-label={`${player.first} ${player.last}, open`}
    >
      {newest ? (
        <p className="shrink-0 px-1.5 text-body font-medium" style={{ background: team.color, color: team.onColor }}>
          Newest: Esc closes
        </p>
      ) : null}
      <div className="flex shrink-0 items-center gap-2 pt-1 pr-1 pl-1.5">
        <NumberBlock team={team} player={player} className="h-12 min-w-12 text-heading" />
        <div className="min-w-0 flex-1">
          <p className="flex items-baseline gap-2 overflow-hidden text-body leading-tight">
            {player.first} <Bio player={player} className="min-w-0 truncate" />
          </p>
          <LastName player={player} max={40} />
        </div>
        <CloseTile player={player} />
      </div>
      {player.respelling ? (
        <p className="shrink-0 truncate px-1.5 text-lead leading-tight" style={{ color: team.textColor }}>
          Say it: {player.respelling}
        </p>
      ) : null}
      <StatCells stats={[...player.lead, ...player.more]} className="h-[1.25em] shrink-0 gap-x-3 overflow-hidden px-1.5" />
      <ul className="flex min-h-0 flex-1 flex-col flex-wrap content-start overflow-hidden text-body leading-snug [&>li]:w-full [&>li]:shrink-0 [&>li]:px-1.5">
        {player.facts.map((f) => (
          <li key={f} className="truncate">
            {f}
          </li>
        ))}
      </ul>
    </article>
  );
}

/** A team's own numbers on one line under its bar (record, scoring, ...); whatever doesn't fit is left out whole. */
export function TeamLine({ team, stats, className }: { team: BoardTeam; stats?: { label: string; value: string }[]; className?: string }) {
  return (
    <StatCells
      stats={stats ?? team.numbers ?? []}
      className={cn("h-[1.6rem] shrink-0 items-center gap-x-4 overflow-hidden border-b border-rule px-2 leading-[1.6rem]", className)}
    />
  );
}

/** The wall between two units or groups (Jed, Dec 3): a solid bar in the team color. */
export function Barrier({ team, className }: { team: BoardTeam; className?: string }) {
  return <div role="separator" className={cn("h-1 shrink-0", className)} style={{ background: team.color }} />;
}

/** A team-colored bar: the team's name and a short line on the right. */
export function TeamBar({ team, right }: { team: BoardTeam; right?: string }) {
  return (
    <h2 className="flex shrink-0 items-baseline gap-2 px-2" style={{ background: team.color, color: team.onColor }}>
      <span className="truncate text-lead font-medium">
        {team.school} {team.mascot}
      </span>
      <span className="ml-auto text-body whitespace-nowrap tabular-nums">{right ?? team.record}</span>
    </h2>
  );
}

/** A group's title on a chart: the team color as a thin bar, the name in it. */
export function GroupBar({ team, name }: { team: BoardTeam; name: string }) {
  return (
    <p
      className="shrink-0 px-1.5 text-body leading-snug font-medium"
      style={{ background: team.tint, color: "#0e1116", borderLeft: `4px solid ${team.color}` }}
    >
      {name}
    </p>
  );
}
