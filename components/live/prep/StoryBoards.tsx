"use client";

import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type { LiveTeam } from "@/lib/live/board";
import { hasStoryBoards } from "@/lib/live/prep/sections";
import { storiesOn, type RailStory } from "@/lib/storylines/types";
import { barlow } from "./font";
import { StoryRail, StoryText, storyWords } from "./StoryRail";
import "./prep.css";

// =============================================================================
// Each team's storylines on a board of their own, down its side of the live
// screen with the players between them (Jed, Dec 27). A player's storyline
// starts with their number, and is lit while their tile is open
// (../lightStories.ts); a click checks one off (../checkOff.ts). Nothing
// scrolls and no storyline is left out (Jed, Dec 23). Football still has the
// one shared rail, until Jed picks its layout.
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
  const split = !bare && hasStoryBoards(sport);
  useLayoutEffect(() => {
    if (split && root.current) fitBoards(root.current);
  }, [split, away, home, rail]);
  useEffect(() => {
    const el = root.current;
    if (!split || !el || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(() => fitBoards(el));
    watch.observe(el);
    // Words measured in a stand-in font can wrap differently once ours arrives.
    void document.fonts?.ready.then(() => fitBoards(el));
    return () => watch.disconnect();
  }, [split]);
  // A team with nothing pinned leaves its width to the players.
  const [left, right] = [away, home].map((team) => {
    const stories = split ? storiesOn(rail, team.side) : [];
    return stories.length ? <StoryBoard team={team} stories={stories} /> : null;
  });
  const shared = !bare && !split;
  const columns = [shared && "262px", left && "244px", "minmax(0,1fr)", right && "244px"].filter(Boolean).join(" ");
  return (
    <div ref={root} className="grid min-h-0 gap-2 p-2" style={{ gridTemplateColumns: columns }}>
      {shared ? <StoryRail away={away} home={home} rail={rail} /> : left}
      {children}
      {right}
    </div>
  );
}

export function StoryBoard({ team, stories }: { team: LiveTeam; stories: readonly RailStory[] }) {
  const numbers = new Map(team.players.map((player) => [player.id, player.jersey]));
  return (
    <aside
      className="pb-rail pb-told"
      data-side={team.side}
      aria-label={`${team.school} storylines`}
      style={{ "--barlow": barlow.style.fontFamily, "--team": team.color, "--on-team": team.onColor, "--team-text": team.textColor } as CSSProperties}
    >
      <header>
        <h2>{team.school}</h2>
        <span>{stories.length === 1 ? "1 storyline" : `${stories.length} storylines`}</span>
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
    </aside>
  );
}

/** TUNING, in px: the biggest and smallest the storylines' type goes (13 is the board's floor: Jed, Dec 21). */
const TYPE = { most: 16, least: 13, step: 0.5 };

/** Both boards in the same type, as big as fits. At the smallest, a board's last storylines give up their support lines (each is still on its player). */
function fitBoards(root: HTMLElement) {
  const boards = [...root.querySelectorAll<HTMLElement>(".pb-told")];
  const over = (board: HTMLElement) => board.scrollHeight - board.clientHeight > 1;
  for (const board of boards) {
    board.querySelector<HTMLElement>("[data-stories]")!.style.zoom = "";
    for (const item of board.querySelectorAll("[data-brief]")) item.removeAttribute("data-brief");
  }
  for (let size = TYPE.most; size >= TYPE.least; size -= TYPE.step) {
    root.style.setProperty("--told", `${size}px`);
    if (!boards.some(over)) return;
  }
  for (const board of boards) {
    for (const item of [...board.querySelectorAll<HTMLElement>("[data-story]")].reverse()) {
      if (!over(board)) break;
      item.setAttribute("data-brief", "");
    }
    // Only a window far shorter than a laptop's: drawn smaller, like a team's panel, sooner than scrolled or cut.
    const list = board.querySelector<HTMLElement>("[data-stories]")!;
    if (over(board)) list.style.zoom = String(Math.max(0.1, 1 - (board.scrollHeight - board.clientHeight) / list.offsetHeight));
  }
}
