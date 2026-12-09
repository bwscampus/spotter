import type { CSSProperties, ReactNode } from "react";
import { type LivePlayer, type LiveStat, type LiveTeam, fullName, nameSize } from "@/lib/live/board";
import type { LiveStory } from "@/lib/storylines/types";
import { cn } from "@/lib/utils";

// =============================================================================
// Pieces every live board shares (Phase 5), from the approved mockups
// (app/dev/styleguide/live-board/board/parts.tsx), on real data. A tile is
// drawn once with both faces; boardWriter.ts flips between them. What changes
// when a tile opens is CSS keyed on the tile's data-open and data-newest, so
// no React render runs (TECH_RULES rule 1). No animation, no transition.
// =============================================================================

/** `stories`: each team's storylines, for a board that draws them itself (an uploaded sheet with them along the bottom). */
export type BoardProps = { away: LiveTeam; home: LiveTeam; stories?: Record<"home" | "away", readonly LiveStory[]> };

/** A tile: one player in one place on the board. `place` tells two places apart (a two-way player in two units). */
export function Tile({
  team,
  player,
  place,
  className,
  style,
  as: As = "div",
  children,
}: {
  team: LiveTeam;
  player: LivePlayer;
  place?: string;
  className?: string;
  style?: CSSProperties;
  as?: "div" | "li";
  children: ReactNode;
}) {
  return (
    <As
      data-tile={`${team.side}:${player.id}${place ? `:${place}` : ""}`}
      data-player={player.id}
      data-team={team.side}
      // The newest open tile wears the accent outline (Jed, Dec 3), drawn inside its edge so a neighbour or the board's edge never hides it.
      className={cn("group/tile data-[newest]:outline-4 data-[newest]:-outline-offset-4 data-[newest]:outline-signal", className)}
      style={style}
    >
      {children}
    </As>
  );
}

/** The resting face: a button that opens the tile. */
export function RestFace({ player, className, style, children }: { player: LivePlayer; className?: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <button type="button" data-face="rest" aria-label={`Open ${player.first} ${player.last}`} className={className} style={style}>
      {children}
    </button>
  );
}

/** The open face, drawn hidden until the tile opens. */
export function OpenFaceShell({ player, className, style, children }: { player: LivePlayer; className?: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <article data-face="open" hidden aria-label={`${player.first} ${player.last}, open`} className={className} style={style}>
      {children}
    </article>
  );
}

/** The LAST name as big as its box allows (container units), never under 18px unless a board says so. */
export function LastName({ player, max, min, className }: { player: LivePlayer; max: number; min?: number; className?: string }) {
  return (
    <span className={cn("block [container-type:inline-size]", className)}>
      <span className="block truncate leading-[1.05] font-medium tracking-[-0.01em] uppercase" style={{ fontSize: nameSize(player.last, max, min) }}>
        {player.last}
      </span>
    </span>
  );
}

/**
 * Scoring stats go first in a tile opened after a scoring word ("Bucket,
 * Pruitt!"): the tile's data-scoring flips their CSS order, no render.
 */
export const scoringFirst = "group-data-[scoring]/tile:data-[scoring-stat]:-order-1";
/** A scoring stat past the usual six shows only in a tile a scoring word opened. */
export const extraHidden = "hidden group-data-[scoring]/tile:flex";

/** Stat cells: the value big enough to read, the label quieter beside it. */
export function StatCells({ stats, className }: { stats: LiveStat[]; className?: string }) {
  return (
    <dl className={cn("flex flex-wrap gap-x-3 text-body leading-tight", className)}>
      {stats.map((s, i) => (
        <div
          key={`${s.label}-${i}`}
          data-check="stat"
          data-scoring-stat={s.scoring ? "" : undefined}
          className={cn("flex items-baseline gap-1", scoringFirst, s.extra && extraHidden)}
        >
          <dd className="font-medium tabular-nums">{s.value}</dd>
          <dt className="text-slate">{s.label}</dt>
        </div>
      ))}
    </dl>
  );
}

/**
 * The small × in an open tile's top-right corner (Jed, Dec 3). It closes just
 * this tile, so it's the way to close one of two players who share a name.
 * The glyph is small; the tap area is still 40px.
 */
export function CloseTile({ player, className }: { player: LivePlayer; className?: string }) {
  return (
    <button
      type="button"
      data-close
      aria-label={`Close ${player.first} ${player.last}`}
      className={cn("-my-1 grid size-10 shrink-0 place-items-center self-start text-title leading-none text-ink hover:bg-page/80", className)}
    >
      ×
    </button>
  );
}

/**
 * Shown only on the newest open tile, the one Esc closes; and beside it, on a
 * tile a booth partner opened, a still mark with their name (Jed, Dec 6). The
 * board writer sets data-from="partner" and writes the name into
 * [data-partner-tag]: no React render.
 */
export function NewestTag({ team, block = false }: { team: LiveTeam; block?: boolean }) {
  return (
    <>
      <span
        className={cn(
          "hidden shrink-0 px-2 text-body font-medium whitespace-nowrap",
          block ? "group-data-[newest]/tile:block" : "group-data-[newest]/tile:inline",
        )}
        style={{ background: team.color, color: team.onColor }}
      >
        Newest: Esc closes
      </span>
      <span
        data-partner-tag
        className={cn(
          "hidden shrink-0 border border-ink px-2 text-body font-medium whitespace-nowrap text-ink",
          block ? "group-data-[from=partner]/tile:block" : "group-data-[from=partner]/tile:inline",
        )}
      >
        Opened by your partner
      </span>
    </>
  );
}

/** Position, grade, height and weight on one line. */
export function Bio({ player, className }: { player: LivePlayer; className?: string }) {
  return (
    <span className={cn("text-body whitespace-nowrap text-slate", className)}>
      {[player.position, player.grade, player.height, player.weight].filter(Boolean).join(" ")}
    </span>
  );
}

/** A player's number block: filled in the team color for a starter, outlined for a backup (Jed's spotting board). */
export function NumberBlock({ team, player, className }: { team: LiveTeam; player: LivePlayer; className?: string }) {
  return (
    <span
      className={cn("grid shrink-0 place-items-center px-1 leading-none font-medium tabular-nums", className)}
      style={player.starter ? { background: team.color, color: team.onColor } : { color: team.textColor, boxShadow: `inset 0 0 0 2px ${team.color}` }}
    >
      {player.jersey}
    </span>
  );
}

/** "Say it: …" in the team's text color, when the name has a respelling. */
export function SayIt({ team, player, className }: { team: LiveTeam; player: LivePlayer; className?: string }) {
  if (!player.respelling) return null;
  return (
    <p className={cn("shrink-0 truncate text-lead leading-tight", className)} style={{ color: team.textColor }}>
      Say it: {player.respelling}
    </p>
  );
}

/**
 * A list of facts: as many whole lines as fit, never one cut in half.
 * Each line is full width, so a line that doesn't fit wraps into a hidden
 * second column. A flex line always keeps its first item, so an empty
 * zero-height ::before goes first: then even the first fact hides when there's
 * no room for one whole line.
 */
export const wholeLines =
  "flex min-h-0 flex-1 flex-col flex-wrap content-start overflow-hidden before:h-0 before:w-full before:shrink-0 [&>li]:w-full [&>li]:shrink-0";

export function Facts({ player, className }: { player: LivePlayer; className?: string }) {
  if (!player.facts.length) return null;
  return (
    <ul className={cn(wholeLines, "text-body leading-snug", className)}>
      {player.facts.map((f, i) => (
        <li key={i} data-check="fact" className="truncate">
          {f}
        </li>
      ))}
    </ul>
  );
}

/**
 * A resting chip and its open face in one tile: number block, slot and first
 * name on one line, the LAST name across the chip, then the lead stats if
 * asked. Open, it shows everything a board box carries, filling its space.
 */
export function ChipTile({
  team,
  player,
  place,
  stats = 0,
  label,
  minName,
  maxName = 26,
  className,
  style,
}: {
  team: LiveTeam;
  player: LivePlayer;
  place?: string;
  stats?: number;
  label?: string;
  minName?: number;
  maxName?: number;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <Tile team={team} player={player} place={place} className={cn("flex min-h-0 min-w-0", className)} style={style}>
      <RestFace
        player={player}
        className="flex min-h-0 min-w-0 flex-1 flex-col flex-wrap content-start justify-center gap-x-4 overflow-hidden border border-rule bg-surface px-1 text-left hover:border-edge [&>*]:w-full"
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
      </RestFace>
      <OpenFace team={team} player={player} />
    </Tile>
  );
}

/** An open player: everything a board box carries, filling the space it's given. Lines that don't fit are left out whole. */
export function OpenFace({ team, player, className }: { team: LiveTeam; player: LivePlayer; className?: string }) {
  return (
    <OpenFaceShell
      player={player}
      className={cn("flex min-h-0 min-w-0 flex-1 flex-col flex-wrap content-start gap-x-4 overflow-hidden border-2 [&>*]:w-full", className)}
      style={{ borderColor: team.color, background: team.tint }}
    >
      <NewestTag team={team} block />
      <div className="flex shrink-0 items-center gap-2 pt-1 pr-1 pl-1.5">
        <NumberBlock team={team} player={player} className="h-10 min-w-10 text-title" />
        <p className="flex min-w-0 flex-1 items-baseline gap-2 overflow-hidden text-body leading-tight">
          {player.first} <Bio player={player} className="min-w-0 truncate text-ink" />
        </p>
        <CloseTile player={player} />
      </div>
      {/* The LAST name has the tile's whole width, so a narrow spot never cuts it off. */}
      <LastName player={player} max={40} className="shrink-0 px-1.5" />
      <SayIt team={team} player={player} className="px-1.5" />
      <StatCells stats={[...player.lead, ...player.more]} className="h-[1.25em] shrink-0 gap-x-3 overflow-hidden px-1.5" />
      <Facts player={player} className="[&>li]:px-1.5" />
    </OpenFaceShell>
  );
}

/** A team's own numbers on one line under its bar (record, scoring, ...); whatever doesn't fit is left out whole. */
export function TeamLine({ stats, className }: { stats: LiveStat[]; className?: string }) {
  if (!stats.length) return null;
  return (
    <StatCells stats={stats} className={cn("h-[1.6rem] shrink-0 items-center gap-x-4 overflow-hidden border-b border-rule px-2 leading-[1.6rem]", className)} />
  );
}

/** The wall between two units or groups (Jed, Dec 3): a solid bar in the team color. */
export function Barrier({ team, className }: { team: LiveTeam; className?: string }) {
  return <div role="separator" className={cn("h-1 shrink-0", className)} style={{ background: team.color }} />;
}

/** "5-1, W3", or what of it there is. */
export function recordLine(team: LiveTeam): string {
  return [team.record, team.streak].filter(Boolean).join(", ");
}

/** A team-colored bar: the team's name and a short line on the right. */
export function TeamBar({ team, right, className }: { team: LiveTeam; right?: string; className?: string }) {
  return (
    <h2 className={cn("flex shrink-0 items-baseline gap-2 px-2", className)} style={{ background: team.color, color: team.onColor }}>
      <span className="truncate text-lead font-medium">{fullName(team)}</span>
      <span className="ml-auto text-body whitespace-nowrap tabular-nums">{right ?? team.record ?? ""}</span>
    </h2>
  );
}

/** A group's title on a chart: the team color as a thin bar, the name in it. */
export function GroupBar({ team, name }: { team: LiveTeam; name: string }) {
  return (
    <p
      className="shrink-0 px-1.5 text-body leading-snug font-medium"
      style={{ background: team.tint, color: "#0e1116", borderLeft: `4px solid ${team.color}` }}
    >
      {name}
    </p>
  );
}

/** A board with no players for a team says so, plainly, where its players would be. */
export function NoPlayers({ team }: { team: LiveTeam }) {
  return <p className="p-3 text-body text-slate">No players saved for the {team.mascot || team.school}. Add them on the team&apos;s page.</p>;
}
