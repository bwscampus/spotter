"use client";

import { type CSSProperties, useCallback, useEffect, useRef, type Ref } from "react";
import { fullName, type LivePlayer, type LiveTeam } from "@/lib/live/board";
import { type Placed, type UnitBox, unitBoxes } from "@/lib/live/football";
import { cn } from "@/lib/utils";
import { CLOSE_ALL_EVENT } from "../boardWriter";
import { GroupBar, LastName, NoPlayers, NumberBlock, OpenFace, RestFace, StatCells, TeamBar, Tile, recordLine, type BoardProps } from "../parts";

// Football A, "Unit boxes", after Jed's own spotting board and the two-deep
// boards broadcasters use (mockup: app/dev/styleguide/live-board/board/
// FootballUnits.tsx): one box per position group, starters first (filled
// number), then backups (outlined), placed from each player's position by
// lib/live/football.ts. The team with the ball shows its offense, the other
// its defense; "Switch" (or Tab) flips both. A solid team-color wall runs
// between boxes (the color shows through the gaps). An open player grows in
// place: their chip takes over the box and the rest of the group shrinks to a
// line of numbers and names at its foot, by CSS on data-open. The row of
// boxes holding an open player grows (its weight × ROW_GROWS), and two or
// three open in one box stack, sharing its height. No other box
// moves. A long LAST name may drop to 16px here (Jed, Dec 3).
//
// Who has the ball is not React state (TECH_RULES rule 1): both arrangements
// are drawn, one hidden, and a switch closes every tile and flips `hidden`.
// The away team has the ball first.

export function FootballUnits({ away, home }: BoardProps) {
  const { first, second, flip } = usePossession();
  return (
    <>
      <UnitsView ref={first} offense={away} away={away} home={home} flip={flip} />
      <UnitsView ref={second} hidden offense={home} away={away} home={home} flip={flip} />
    </>
  );
}

// -----------------------------------------------------------------------------
// Possession: shared with the formation
// -----------------------------------------------------------------------------

/** True when a key press belongs to a text field or a dialog, not the board. */
function keyIsForSomethingElse(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return true;
  return target.closest("dialog, [role='dialog'], [role='menu']") !== null;
}

/**
 * The two arrangements (one per team with the ball) and the switch between
 * them: close every open tile (boardWriter's CLOSE_ALL_EVENT, dispatched from
 * inside the board), then flip `hidden` on both. Tab does it too, unless the
 * focus is in a text field or a dialog. No React render.
 */
export function usePossession() {
  const first = useRef<HTMLDivElement>(null);
  const second = useRef<HTMLDivElement>(null);
  const flip = useCallback(() => {
    const a = first.current;
    const b = second.current;
    if (!a || !b) return;
    (a.hidden ? b : a).dispatchEvent(new CustomEvent(CLOSE_ALL_EVENT, { bubbles: true }));
    a.hidden = !a.hidden;
    b.hidden = !b.hidden;
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
      // A printed copy of the board (components/print) never takes Tab: the print screen's own keys keep working.
      if (keyIsForSomethingElse(event.target) || !first.current?.isConnected || first.current.closest("[data-paper]")) return;
      event.preventDefault();
      if (!event.repeat) flip();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flip]);
  return { first, second, flip };
}

/** "Otters have the ball", in the team's text color. */
export function HasTheBall({ team }: { team: LiveTeam }) {
  return (
    <p className="text-body whitespace-nowrap">
      <span className="font-medium" style={{ color: team.textColor }}>
        {team.mascot || team.school}
      </span>{" "}
      have the ball
    </p>
  );
}

/** The one press that flips who has the ball. */
export function SwitchButton({ flip }: { flip: () => void }) {
  return (
    <button
      type="button"
      data-paper-hide
      onClick={flip}
      className="min-h-8 shrink-0 border border-edge bg-surface px-3 text-body whitespace-nowrap hover:bg-page"
    >
      Switch (Tab)
    </button>
  );
}

// -----------------------------------------------------------------------------
// The board
// -----------------------------------------------------------------------------

function UnitsView({
  ref,
  hidden,
  offense,
  away,
  home,
  flip,
}: {
  ref: Ref<HTMLDivElement>;
  hidden?: boolean;
  offense: LiveTeam;
  away: LiveTeam;
  home: LiveTeam;
  flip: () => void;
}) {
  return (
    <div ref={ref} hidden={hidden} data-possession={offense.side} className="flex h-full min-h-0 flex-col gap-1">
      <div className="flex h-10 shrink-0 items-center gap-3 border border-rule bg-surface px-2">
        <span className="size-3 shrink-0 rounded-full" style={{ background: offense.color }} aria-hidden />
        <HasTheBall team={offense} />
        <span className="ml-auto" />
        <SwitchButton flip={flip} />
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-2">
        {[away, home].map((team) => (
          <Half key={team.side} team={team} unit={team.side === offense.side ? "offense" : "defense"} />
        ))}
      </div>
    </div>
  );
}

/** How much more room a row of boxes takes while it holds an open player: enough for two stacked open chips in QB/RB at 1280x800. */
const ROW_GROWS = 1.6;
/** Each row's height is --rN (inline), or its grown --rN-open while a box in it holds an open player: the class sets --gN, which the template reads first. CSS only, no render. */
const ROW_GROWS_CLASS = [0, 1, 2, 3, 4]
  .map(
    (i) =>
      ({
        0: "has-[[data-row=r0]_[data-open]]:[--g0:var(--r0-open)]",
        1: "has-[[data-row=r1]_[data-open]]:[--g1:var(--r1-open)]",
        2: "has-[[data-row=r2]_[data-open]]:[--g2:var(--r2-open)]",
        3: "has-[[data-row=r3]_[data-open]]:[--g3:var(--r3-open)]",
        4: "has-[[data-row=r4]_[data-open]]:[--g4:var(--r4-open)]",
      })[i],
  )
  .join(" ");

function rowSizes(weights: number[]): CSSProperties {
  const vars: Record<string, string> = {};
  weights.forEach((w, i) => {
    vars[`--r${i}`] = `minmax(0, ${w}fr)`;
    vars[`--r${i}-open`] = `minmax(0, ${w * ROW_GROWS}fr)`;
  });
  return vars as CSSProperties;
}

function Half({ team, unit }: { team: LiveTeam; unit: "offense" | "defense" }) {
  const rows = unitBoxes(team.players, unit);
  const prefix = unit === "offense" ? "o" : "d";
  const name = unit === "offense" ? "Offense" : "Defense";
  return (
    <section className="flex min-h-0 flex-col" aria-label={`${fullName(team)} ${unit}`}>
      <TeamBar team={team} right={[name, recordLine(team)].filter(Boolean).join(", ")} />
      {rows.length ? (
        // The team color shows through the gaps: a solid wall between boxes.
        <div
          className={cn("grid min-h-0 flex-1 grid-cols-4 gap-1 border-x-4 border-b-4 pt-1", ROW_GROWS_CLASS)}
          style={{
            ...rowSizes(rows.map((r) => r.weight)),
            gridTemplateRows: rows.map((_, i) => `var(--g${i}, var(--r${i}))`).join(" "),
            background: team.color,
            borderColor: team.color,
          }}
        >
          {rows.flatMap((r, i) => r.boxes.map((box) => <Box key={box.key} team={team} box={box} row={i} place={`${prefix}-${box.key}`} />))}
        </div>
      ) : (
        <div className="min-h-0 flex-1 border-x-4 border-b-4 bg-surface" style={{ borderColor: team.color }}>
          {team.players.length ? <p className="p-3 text-body text-slate">No {unit} players on the roster.</p> : <NoPlayers team={team} />}
        </div>
      )}
    </section>
  );
}

/**
 * A box: a grid of chips. When one opens (has-[[data-open]]) the box turns
 * into a wrapping row: the open chip first and full width, then the rest as
 * one line of numbers and names; lines that don't fit fall out of the box
 * whole. Chips past the box's room are drawn hidden, so naming one opens it.
 */
function Box({ team, box, row, place }: { team: LiveTeam; box: UnitBox<LivePlayer>; row: number; place: string }) {
  return (
    <div data-row={`r${row}`} className="flex min-h-0 min-w-0 flex-col bg-surface px-1 pb-1" style={{ gridColumn: `span ${box.span}` }}>
      <GroupBar team={team} name={box.name} />
      <div
        className="group/box grid min-h-0 flex-1 gap-1 overflow-hidden pt-1 [--open-h:calc(100%-1.85rem)] has-[[data-open]]:flex has-[[data-open]]:flex-wrap has-[[data-open]]:content-start has-[[data-open]]:gap-x-3 has-[[data-open]~[data-open]]:[--open-h:calc((100%-2.1rem)/2)] has-[[data-open]~[data-open]~[data-open]]:[--open-h:calc((100%-2.35rem)/3)]"
        style={{ gridTemplateColumns: `repeat(${box.cols}, minmax(0, 1fr))`, gridAutoRows: "minmax(0, 1fr)" }}
      >
        {box.players.map((placed, i) => (
          <UnitChip key={placed.player.id} team={team} placed={placed} place={place} boxName={box.name} beyond={i >= box.cap} />
        ))}
      </div>
    </div>
  );
}

/** One player in a box: the chip (number, label and first name, the LAST name, two stats) or, while a box-mate is open, "54 HARGROVE". */
function UnitChip({ team, placed, place, boxName, beyond }: { team: LiveTeam; placed: Placed<LivePlayer>; place: string; boxName: string; beyond: boolean }) {
  const { player, label } = placed;
  const shown = label && label.length <= 3 && label !== boxName ? label : null;
  return (
    <Tile
      team={team}
      player={player}
      place={place}
      className={cn(
        "flex min-h-0 min-w-0 data-[open]:order-first data-[open]:h-(--open-h) data-[open]:basis-full",
        beyond && "hidden data-[open]:flex",
      )}
    >
      <RestFace
        player={player}
        className="flex min-h-0 min-w-0 flex-1 flex-col flex-wrap content-start justify-center gap-x-4 overflow-hidden border border-rule bg-surface px-1 text-left group-has-[[data-open]]/box:block group-has-[[data-open]]/box:border-0 group-has-[[data-open]]/box:bg-transparent group-has-[[data-open]]/box:px-0 hover:border-edge"
      >
        <span className="contents group-has-[[data-open]]/box:hidden">
          <span className="flex w-full min-w-0 items-center gap-1.5 text-body leading-tight">
            <NumberBlock team={team} player={player} className="h-8 min-w-8 text-lead" />
            {shown ? (
              <span className="font-medium" style={{ color: team.textColor }}>
                {shown}
              </span>
            ) : null}
            <span className="truncate text-slate">{player.first}</span>
          </span>
          <LastName player={player} max={26} min={16} className="w-full" />
          <StatCells stats={player.lead.slice(0, 2)} className="h-[1.25em] w-full gap-x-2 overflow-hidden" />
        </span>
        <span className="hidden text-body leading-[1.6rem] whitespace-nowrap group-has-[[data-open]]/box:inline">
          <span className="font-medium tabular-nums" style={{ color: team.textColor }}>
            {player.jersey}
          </span>{" "}
          {player.last}
        </span>
      </RestFace>
      <OpenFace team={team} player={player} />
    </Tile>
  );
}
