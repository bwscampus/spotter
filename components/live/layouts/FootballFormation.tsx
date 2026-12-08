"use client";

import type { Ref } from "react";
import type { LivePlayer, LiveTeam } from "@/lib/live/board";
import { FORMATION_COLUMNS, formation, type OnField, openSpan, type Placed } from "@/lib/live/football";
import { Barrier, ChipTile, NoPlayers, OpenFace, RestFace, TeamBar, Tile, recordLine, type BoardProps } from "../parts";
import { HasTheBall, SwitchButton, usePossession } from "./FootballUnits";

// Football B, "Formation", after the formation spotting charts broadcasters
// build (mockup: app/dev/styleguide/live-board/board/FootballFormation.tsx),
// drawn bottom to top (Jed, Dec 3): the team with the ball at the bottom in a
// base formation, facing up at the other team's 4-3 across the line of
// scrimmage, which says who has the ball and carries the Switch (Tab).
// Eleven a side are placed from the starters' positions (lib/live/football.ts);
// everyone else runs along a strip at each team's outer edge, behind a solid
// team-color wall. A long LAST name may drop to 16px (Jed, Dec 3).
//
// An open player grows in place: their row gets taller (CSS on data-open) and
// their spot spreads into the empty spots beside it, or on the line, where
// there are none, their column gets wider (arrangeFormation, run by the board
// writer after every open and close). A player who isn't on the field opens
// in their team's strip, which grows to hold them.
//
// Who has the ball is not React state (TECH_RULES rule 1): both arrangements
// are drawn, one hidden, and a switch closes every tile and flips `hidden`.
// The away team has the ball first.

/**
 * How much taller an open player's row is than a resting one. At 1280x800, with
 * one tile open on each team, 2.2 leaves the open rows ~120px (tag, header and
 * the LAST name) and the resting rows ~57px, which holds a chip's number line
 * and a LAST name of at most 17px (Jed allowed 16px on football, Dec 3).
 */
const OPEN_ROW = "has-[[data-open]]:grow-[2.2]";

export function FootballFormation({ away, home }: BoardProps) {
  const { first, second, flip } = usePossession();
  return (
    <>
      <Arrangement ref={first} offense={away} defense={home} flip={flip} />
      <Arrangement ref={second} hidden offense={home} defense={away} flip={flip} />
    </>
  );
}

/**
 * Makes room for open spots by more than CSS: each spreads over the empty
 * spots beside it (grid-column) or, with none left, widens its column
 * (grid-template-columns). Two or three open in one row each take their own
 * columns, never the same ones (voice opens up to three). Only the
 * arrangement on show counts; everything is put back first, so with nothing
 * open the board is as drawn.
 */
export function arrangeFormation(root: HTMLElement): void {
  for (const row of root.querySelectorAll<HTMLElement>("[data-formation-row]")) {
    const spots = [...row.querySelectorAll<HTMLElement>(":scope > [data-spot]")];
    row.style.gridTemplateColumns = "";
    for (const spot of spots) spot.style.gridColumn = spot.dataset.col ?? "";
    if (row.closest("[hidden]")) continue;
    const open = spots.filter((spot) => spot.querySelector("[data-tile][data-open]"));
    if (!open.length) continue;
    const taken = new Set(spots.map((spot) => Number(spot.dataset.col)));
    const wide = new Set<number>();
    for (const spot of open) {
      const col = Number(spot.dataset.col);
      const [lo, hi] = openSpan(col, taken);
      if (lo === hi) wide.add(col);
      else {
        spot.style.gridColumn = `${lo} / ${hi + 1}`;
        for (let c = lo; c <= hi; c++) taken.add(c);
      }
    }
    if (wide.size) row.style.gridTemplateColumns = Array.from({ length: FORMATION_COLUMNS }, (_, i) => (wide.has(i + 1) ? "minmax(0, 2.2fr)" : "minmax(0, 1fr)")).join(" ");
  }
}

function Arrangement({
  ref,
  hidden,
  offense,
  defense,
  flip,
}: {
  ref: Ref<HTMLDivElement>;
  hidden?: boolean;
  offense: LiveTeam;
  defense: LiveTeam;
  flip: () => void;
}) {
  const d = formation(defense.players, "defense");
  const o = formation(offense.players, "offense");
  return (
    <div ref={ref} hidden={hidden} data-possession={offense.side} className="flex h-full min-h-0 flex-col border border-rule bg-surface">
      <TeamBar team={defense} right={["Defense", recordLine(defense)].filter(Boolean).join(", ")} />
      <Strip team={defense} unit="d" strip={d.strip} />
      <Barrier team={defense} />
      {/* Defense: deepest row at the top, down to the line. */}
      {([2, 1, 0] as const).map((depth) => (
        <Row key={`d${depth}`} team={defense} unit="d" spots={d.field.filter((f) => f.spot.depth === depth)} />
      ))}
      {/* The line of scrimmage carries who has the ball and the one press that flips it (Tab too). */}
      <div className="flex shrink-0 items-center gap-2 px-2" aria-label="Line of scrimmage" role="group">
        <span className="h-0 flex-1 border-t-4 border-dashed border-ink/70" />
        <span className="size-3 shrink-0 rounded-full" style={{ background: offense.color }} aria-hidden />
        <HasTheBall team={offense} />
        <SwitchButton flip={flip} />
        <span className="h-0 flex-1 border-t-4 border-dashed border-ink/70" />
      </div>
      {/* Offense: on the line first, back to the deepest row at the bottom. */}
      {([0, 1, 2] as const).map((depth) => (
        <Row key={`o${depth}`} team={offense} unit="o" spots={o.field.filter((f) => f.spot.depth === depth)} />
      ))}
      <Barrier team={offense} />
      <Strip team={offense} unit="o" strip={o.strip} />
      <TeamBar team={offense} right={["Offense", recordLine(offense)].filter(Boolean).join(", ")} />
    </div>
  );
}

/** One row of spots across eight columns. Each spot carries its column, so arrangeFormation can spread an open one and put it back. */
function Row({ team, unit, spots }: { team: LiveTeam; unit: "o" | "d"; spots: OnField<LivePlayer>[] }) {
  return (
    <div data-formation-row className={`grid min-h-0 grow basis-0 grid-cols-8 grid-rows-[minmax(0,1fr)] gap-1 px-1 py-0.5 ${OPEN_ROW}`}>
      {spots.map(({ player, spot }) => (
        <div key={spot.key} data-spot data-col={spot.col} className="flex min-h-0 min-w-0" style={{ gridColumn: String(spot.col), gridRow: "1" }}>
          <ChipTile team={team} player={player} place={`f${unit}-${spot.key}`} label={spot.label} stats={1} minName={16} maxName={17} className="flex-1" />
        </div>
      ))}
    </div>
  );
}

/**
 * Everyone not on the field, as label, number and name; lines that don't fit
 * are left out whole. A player here who opens comes first, two columns wide
 * and six lines tall, and the strip turns into a grid that flows the rest of
 * the names around them (has-[[data-open]], no script).
 */
function Strip({ team, unit, strip }: { team: LiveTeam; unit: "o" | "d"; strip: Placed<LivePlayer>[] }) {
  if (!team.players.length) return <NoPlayers team={team} />;
  return (
    <ul
      className="mx-1 my-0.5 flex h-[3.2rem] shrink-0 auto-rows-[1.6rem] grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] flex-wrap content-start gap-x-3 overflow-hidden text-body leading-[1.6rem] has-[[data-open]]:grid has-[[data-open]]:h-[9.6rem]"
      aria-label={`${team.mascot || team.school} backups and specialists`}
    >
      {strip.map(({ player, label }) => (
        <Tile
          key={player.id}
          as="li"
          team={team}
          player={player}
          place={`s${unit}`}
          className="flex min-w-0 data-[open]:order-first data-[open]:col-span-2 data-[open]:row-span-6"
        >
          <RestFace player={player} className="max-w-full min-w-0 truncate text-left whitespace-nowrap hover:bg-page">
            {label && label.length <= 4 ? <span className="text-slate">{label} </span> : null}
            <span className="font-medium tabular-nums" style={{ color: team.textColor }}>
              {player.jersey}
            </span>{" "}
            {player.last}
          </RestFace>
          <OpenFace team={team} player={player} />
        </Tile>
      ))}
    </ul>
  );
}
