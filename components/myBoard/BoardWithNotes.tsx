"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { BoardCanvas } from "@/components/landing/BoardCanvas";
import { fullName, type LivePlayer } from "@/lib/live/board";
import { cn } from "@/lib/utils";
import type { SavedBoard } from "@/lib/live/template";
import { FACTS, type Fact } from "@/lib/yourBoard/layout";
import type { BoardGame } from "@/lib/practice/blankGame";
import { DrawnBoard } from "./BoardsList";

// The board someone uploaded, with a button over each of its boxes to say what
// to change (Jed, Dec 28: "They can select any box and comment or just give
// general stuff"). It can be drawn with their own
// saved teams (Jed, Dec 29), so what's sent about a box says whose it is and
// what it's for, never a team's or a player's name.

/** A box on the board that can be commented on. `about` is what the person sees it called, `asked` what the reader is told. */
export type Spot = {
  about: string;
  asked: string;
  /** Its number on the board (lib/yourBoard/edit.ts), or null on a board from before those. */
  box: number | null;
  /** The team info in it: one box of several cards is clicked a card at a time. */
  kinds?: Fact[];
  /** Team info in an empty spot among the players. */
  spare?: boolean;
};
type Placed = Spot & { id: string; style: CSSProperties };
/** The same box after others have moved: its number and what it's called. */
export const spotKey = (spot: Spot) => `${spot.box}|${spot.about}`;

const text = (el: Element | null | undefined) => el?.textContent?.trim() ?? "";

/** The same words with whose it is in place of the team's name, which never leaves with a note. */
export function unnamed(about: string, { away, home }: Pick<BoardGame, "away" | "home">): string {
  const said = new Map<string, string>();
  for (const team of [away, home])
    for (const name of [fullName(team), team.school, team.mascot])
      // A name both teams have says neither.
      if (name) said.set(name, said.has(name) && said.get(name) !== `the ${team.side} team` ? "a team" : `the ${team.side} team`);
  // The longest first, or "Central" would leave the "Catholic" of "Central Catholic" behind.
  return [...said].sort(([a], [b]) => b.length - a.length).reduce((words, [name, instead]) => words.replaceAll(name, instead), about);
}

/** The boxes of a board from before the new layouts (TemplateBoard): its players, each team's name bar, and storylines under them. */
function olderBox(el: HTMLElement, game: BoardGame): { id: string; about: string; asked?: string } | null {
  const { tile, player: id, team: side } = el.dataset;
  if (tile) {
    const player = (side === "home" ? game.home : game.away).players.find((p) => p.id === id);
    return player ? { id: tile, ...playerBox(player) } : null;
  }
  const label = el.closest("section")?.getAttribute("aria-label") ?? "Team";
  return el.matches("h2") ? { id: `team:${label}`, about: `Team bar: ${label}` } : { id: `stories:${label}`, about: `${label} storylines` };
}

const playerBox = (player: LivePlayer) => ({
  about: `Player: ${player.jersey} ${player.last}${player.position ? `, ${player.position}` : ""}`,
  asked: `A player's box (${player.position || "any position"})`,
});

/** What a box is called, read from the board as it's drawn. */
function nameOf(el: HTMLElement, game: BoardGame): { about: string; asked?: string } | null {
  const side = el.closest<HTMLElement>("[data-side]")?.dataset.side;
  const team = side === "home" ? game.home : side === "away" ? game.away : null;
  switch (el.dataset.is) {
    case "tile": {
      if ("off" in el.dataset) return null;
      const player = team?.players.find((p) => p.id === el.dataset.player);
      return player ? playerBox(player) : null;
    }
    case "team":
      return { about: `Team bar: ${text(el.querySelector("h2"))}` };
    case "stories":
      return { about: el.getAttribute("aria-label") ?? "Storylines" };
    case "matchup":
    case "info":
      // Its heading can be a real team's own ("Coach" and a name), so what's sent is what the box holds.
      return {
        about: text(el.querySelector("h3 span")) || "Team info",
        asked:
          el.dataset.is === "matchup"
            ? "The matchup box"
            : `Team info: ${el.dataset.kinds?.replaceAll(" ", ", ") || "a box"}${"spare" in el.dataset ? ", in an empty spot among the players" : ""}`,
      };
    case "band":
    case "tag":
      return { about: `Heading: ${text(el.querySelector(".yb-titled") ?? el)}` };
    case "list":
      return { about: text(el.querySelector("h3")) || "Roster" };
    case "field":
      return { about: el.getAttribute("aria-label") ?? "The field" };
    case "line":
      return { about: text(el.querySelector("b")) || "Team info", asked: "Team info on one line" };
    case "chips":
      return { about: "Team info" };
    default:
      return null;
  }
}

/**
 * The board, drawn as it will be, with a clear button over each box. The
 * numbers on it are the notes in the list beside it.
 */
export function BoardWithNotes({
  layout,
  game,
  picked,
  numbers,
  onPick,
  faded = false,
}: {
  layout: SavedBoard["template"];
  game: BoardGame;
  picked: string | null;
  numbers: ReadonlyMap<string, number>;
  /** Left out when nothing can be said about it: a redo is on its way, or none are left. */
  onPick?: (spot: Spot) => void;
  faded?: boolean;
}) {
  const frame = useRef<HTMLDivElement | null>(null);
  const [spots, setSpots] = useState<Placed[]>([]);

  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return;
    let timer = 0;
    const measure = () => {
      const page = el.getBoundingClientRect();
      if (!page.width) return;
      const pct = (n: number, of: number) => `${((n / of) * 100).toFixed(3)}%`;
      setSpots(
        [...el.querySelectorAll<HTMLElement>("v" in layout ? "[data-yb]" : "[data-tile], h2, [data-stories]")].flatMap((box) => {
          const named: { id?: string; about: string; asked?: string } | null = "v" in layout ? nameOf(box, game) : olderBox(box, game);
          const r = box.getBoundingClientRect();
          if (!named || r.width < 4 || r.height < 4) return [];
          return [
            {
              id: named.id ?? box.dataset.yb!,
              box: box.dataset.n === undefined ? null : Number(box.dataset.n) + 1,
              about: named.about,
              kinds: (box.dataset.kinds ?? "").split(" ").flatMap((kind) => FACTS.find((fact) => fact === kind) ?? []),
              spare: "spare" in box.dataset,
              asked: named.asked ?? unnamed(named.about, game),
              style: {
                left: pct(r.left - page.left, page.width),
                top: pct(r.top - page.top, page.height),
                width: pct(r.width, page.width),
                height: pct(r.height, page.height),
              },
            },
          ];
        }),
      );
    };
    // The board settles in a few steps (its size, then its fonts): measured once it's still.
    const later = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(measure, 60);
    };
    later();
    const size = new ResizeObserver(later);
    size.observe(el);
    const moves = new MutationObserver(later);
    moves.observe(el, { subtree: true, attributes: true, attributeFilter: ["style"] });
    return () => {
      window.clearTimeout(timer);
      size.disconnect();
      moves.disconnect();
    };
  }, [layout, game]);

  return (
    <div className="relative border border-rule">
      <div ref={frame}>
        <BoardCanvas label="Your board" className={cn("aspect-[1280/800] w-full transition-opacity duration-200", faded && "opacity-40")}>
          <div inert className="h-[800px] w-[1280px] bg-page p-2 text-left text-ink">
            <DrawnBoard template={layout} game={game} />
          </div>
        </BoardCanvas>
      </div>
      {onPick ? (
        <div role="group" aria-label="Boxes you can comment on" className="absolute inset-0">
          {spots.map((spot) => {
            const number = numbers.get(spotKey(spot));
            const on = picked === spotKey(spot);
            return (
              <button
                key={spot.id}
                type="button"
                style={spot.style}
                aria-label={`Comment on ${spot.about}`}
                aria-pressed={on}
                onClick={() => onPick({ about: spot.about, asked: spot.asked, box: spot.box, kinds: spot.kinds, spare: spot.spare })}
                className={cn(
                  "absolute cursor-pointer outline-offset-0 hover:z-10 hover:bg-azure/[0.08] hover:outline-2 hover:outline-azure focus-visible:z-10 focus-visible:outline-3 focus-visible:outline-signal",
                  number !== undefined && "outline-2 outline-azure",
                  on && "z-10 bg-azure/[0.12] outline-3 outline-azure",
                )}
              >
                {number !== undefined ? (
                  <span className="absolute -top-3.5 left-1/2 z-20 grid -translate-x-1/2 size-7 place-items-center rounded-pill bg-azure text-body leading-none font-medium text-on-azure">
                    {number}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
