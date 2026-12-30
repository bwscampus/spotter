"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, type CSSProperties, type ReactNode } from "react";
import type { LiveTeam } from "@/lib/live/board";
import { hasMatchup, quarters } from "@/lib/live/prep/compare";
import { storiesOn, type RailStory } from "@/lib/storylines/types";
import { barlow } from "./font";
import { ByQuarter, Matchup, StoryText, storyWords } from "./pieces";
import "./prep.css";

// =============================================================================
// Each team's storylines on a board of their own, down its side of the live
// screen with the players between them (Jed, Dec 27). A player's storyline
// starts with their number, and is lit while their tile is open
// (../lightStories.ts); a click checks one off (../checkOff.ts). Nothing
// scrolls and no storyline is left out (Jed, Dec 23). Under them, the two teams
// compared and the score by quarter (Jed, Dec 30: "Not just straight rosters").
// =============================================================================

type Props = {
  sport: string;
  away: LiveTeam;
  home: LiveTeam;
  rail: readonly RailStory[];
  /** An uploaded board that draws its own storylines: nothing beside it. */
  bare?: boolean;
  children?: ReactNode;
};

/** The live screen's middle: the players (`children`, always in the same place, so a new storyline never draws them again) with the storylines beside them. */
export function BesideStories({ sport, away, home, rail, bare = false, children }: Props) {
  const root = useRef<HTMLDivElement | null>(null);
  const split = !bare;
  useLayoutEffect(() => {
    if (split && root.current) fitBoards(root.current);
  }, [split, away, home, rail]);
  useEffect(() => {
    const el = root.current;
    if (!split || !el || typeof ResizeObserver === "undefined") return;
    // Its own size, and anything in it or beside it that grows after it was fitted: a late font, a team header taking a second line.
    // In the next frame, because fitting changes the very sizes watched here; fitted again, they come out the same and it rests.
    let frame = 0;
    const watch = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => fitBoards(el));
    });
    for (const part of [el, ...el.querySelectorAll(".pb-told > *, .pb-team > header")]) watch.observe(part);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
    };
  }, [split, away, home, rail]);
  const [lefts, rights] = [away, home].map((team) => (split ? storiesOn(rail, team.side) : []));
  const facts = useMemo(
    () => ({
      matchup: split && hasMatchup(away, home, sport) ? <Matchup away={away} home={home} sport={sport} /> : null,
      quarters: split && quarters(away, home, sport).length ? <ByQuarter away={away} home={home} sport={sport} /> : null,
    }),
    [split, away, home, sport],
  );
  // The matchup under one team's storylines and the score by quarter under the other's. A team with nothing pinned
  // leaves its width to the players, and both go on the other side: with nothing pinned at all, on the left.
  const one = !lefts.length || !rights.length;
  const both = (
    <>
      {facts.matchup}
      {facts.quarters}
    </>
  );
  const any = facts.matchup ?? facts.quarters;
  const left =
    lefts.length || (any && !rights.length) ? (
      <StoryBoard team={away} stories={lefts}>
        {one ? both : facts.matchup}
      </StoryBoard>
    ) : null;
  const right = rights.length ? (
    <StoryBoard team={home} stories={rights}>
      {one ? both : facts.quarters}
    </StoryBoard>
  ) : null;
  const columns = [left && "244px", "minmax(0,1fr)", right && "244px"].filter(Boolean).join(" ");
  return (
    <div ref={root} className="grid min-h-0 gap-2 p-2" style={{ gridTemplateColumns: columns }}>
      {left}
      {children}
      {right}
    </div>
  );
}

/** `children`: what goes under the storylines, at the bottom. */
export function StoryBoard({ team, stories, children }: { team: LiveTeam; stories: readonly RailStory[]; children?: ReactNode }) {
  const numbers = new Map(team.players.map((player) => [player.id, player.jersey]));
  return (
    <aside
      className="pb-rail pb-told"
      data-side={team.side}
      aria-label={stories.length ? `${team.school} storylines` : "Matchup"}
      style={{ "--barlow": barlow.style.fontFamily, "--team": team.color, "--on-team": team.onColor, "--team-text": team.textColor } as CSSProperties}
    >
      {stories.length ? (
        <>
          <header>
            {/* Whose they are is on the team's own header right beside this one, in the same color. */}
            <h2>{stories.length === 1 ? "1 storyline" : `${stories.length} storylines`}</h2>
          </header>
          <ul data-stories>
            {stories.map((story) => {
              const number = story.playerId ? numbers.get(story.playerId) : undefined;
              return (
                // The number isn't part of the words: checkOff.ts keeps a storyline by what it says.
                <li key={story.key} data-story data-check="story" data-words={storyWords(story)} data-story-player={story.playerId ?? undefined}>
                  <span className="pb-told-no">{number ?? <i aria-hidden />}</span>
                  <span>
                    <StoryText story={story} />
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
      {children ? <div className="pb-facts">{children}</div> : null}
    </aside>
  );
}

/** TUNING, in px: the biggest and smallest the storylines' type goes (13 is the board's floor: Jed, Dec 21). */
const TYPE = { most: 16, least: 13, step: 0.5 };

/** The storyline boards' headers are as tall as the team headers between them, which wrap when a team has a lot to say. */
function levelHeaders(root: HTMLElement) {
  root.style.removeProperty("--head");
  const heights = [...root.querySelectorAll<HTMLElement>(".pb-team > header")].map((el) => el.offsetHeight);
  if (heights.length) root.style.setProperty("--head", `${Math.max(...heights)}px`);
}

/** The matchup never shows fewer rows than this for the storylines' sake. */
const LEAST_ROWS = 5;

/**
 * Both boards in the same type, as big as fits. At the smallest, the matchup
 * gives up its last rows, whole, then a board's last storylines give up their
 * support lines (each is still on its player).
 */
function fitBoards(root: HTMLElement) {
  levelHeaders(root);
  const boards = [...root.querySelectorAll<HTMLElement>(".pb-told")];
  const over = (board: HTMLElement) => board.scrollHeight - board.clientHeight > 1;
  for (const board of boards) {
    board.style.setProperty("--shrink", "1");
    for (const item of board.querySelectorAll("[data-brief]")) item.removeAttribute("data-brief");
    for (const item of board.querySelectorAll<HTMLElement>("[data-compare], [data-added]")) item.hidden = false;
  }
  for (let size = TYPE.most; size >= TYPE.least; size -= TYPE.step) {
    root.style.setProperty("--told", `${size}px`);
    if (!boards.some(over)) return;
  }
  for (const board of boards) {
    for (const row of [...board.querySelectorAll<HTMLElement>("[data-compare]")].slice(LEAST_ROWS).reverse()) {
      if (!over(board)) break;
      row.hidden = true;
      // The heading over the added-up rows goes with the last of them.
      const group = row.closest<HTMLElement>("[data-added]");
      if (group && !group.querySelector("[data-compare]:not([hidden])")) group.hidden = true;
    }
    for (const item of [...board.querySelectorAll<HTMLElement>("[data-story]")].reverse()) {
      if (!over(board)) break;
      item.setAttribute("data-brief", "");
    }
    // Only a window far shorter than a laptop's: drawn smaller, like a team's panel, sooner than scrolled or cut.
    if (over(board)) board.style.setProperty("--shrink", String(Math.max(0.1, 1 - (board.scrollHeight - board.clientHeight) / board.scrollHeight)));
  }
}
