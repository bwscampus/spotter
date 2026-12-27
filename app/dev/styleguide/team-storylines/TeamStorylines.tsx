"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createBoardWriter } from "@/components/live/boardWriter";
import { attachCheckOff } from "@/components/live/checkOff";
import { TopBar, TranscriptBar } from "@/components/live/Frame";
import { builtInBoard } from "@/components/live/layouts";
import { lightStories } from "@/components/live/lightStories";
import { barlow } from "@/components/live/prep/font";
import { Matchup, StoryText } from "@/components/live/prep/StoryRail";
import type { LiveTeam } from "@/lib/live/board";
import type { View } from "@/lib/live/prep/place";
import type { RailStory } from "@/lib/storylines/types";
import { designGame } from "../designTeams";
import "./teamStorylines.css";

// =============================================================================
// Mockups, not the product (Jed, Dec 27): the built-in basketball and baseball
// boards with a storyline board for each team, 12 to a team, in five places.
//   ?v=1..5  &sport=basketball|baseball  &open=h1Moreau,r0Calloway  &view=boxes|rows
// The players are the real board; only where the storylines go is new. Nothing
// is heard or saved.
// =============================================================================

const noop = () => undefined;

export function TeamStorylines() {
  const query = useSearchParams();
  const v = ["1", "2", "3", "4", "5"].find((n) => n === query.get("v")) ?? "1";
  const sport = query.get("sport") === "baseball" ? "baseball" : "basketball";
  const open = query.get("open");
  const asked = query.get("view");
  // Four boxes across cut long names where the players' columns are narrow: Rows there.
  const narrow = v === "4" || (sport === "baseball" && (v === "1" || v === "2"));
  return <Mock key={`${v}${sport}`} v={v} sport={sport} open={open} start={asked === "rows" || asked === "boxes" ? asked : narrow ? "rows" : "boxes"} />;
}

function Mock({ v, sport, open, start }: { v: string; sport: "basketball" | "baseball"; open: string | null; start: View }) {
  const main = useRef<HTMLElement | null>(null);
  const [view, setView] = useState<View>(start);
  const game = useMemo(() => designGame(sport, null), [sport]);
  const { Board, arrange } = useMemo(() => builtInBoard(sport), [sport]);
  useEffect(() => {
    const root = main.current;
    if (!root) return;
    const writer = createBoardWriter(root, { arrange, onOpenChange: (ids) => lightStories(root, ids) });
    for (const id of open?.split(",") ?? []) writer.openPlayer(id);
    const checks = attachCheckOff(root);
    return () => {
      checks.destroy();
      writer.destroy();
    };
  }, [arrange, open, view]);
  useLayoutEffect(() => {
    if (main.current) fitStories(main.current);
  });
  useEffect(() => {
    const el = main.current;
    if (!el) return;
    const watch = new ResizeObserver(() => fitStories(el));
    watch.observe(el);
    void document.fonts?.ready.then(() => fitStories(el));
    return () => watch.disconnect();
  }, []);
  const { away, home, rail } = game;
  return (
    <div data-live-board className="relative grid h-dvh w-full grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden bg-page text-ink">
      <TopBar
        away={away}
        home={home}
        neutral={false}
        mic={{ status: "off", graph: null }}
        listening={false}
        fullScreen={false}
        menuOpen={false}
        onMic={noop}
        onFullScreen={noop}
        onMenu={noop}
        onEnd={noop}
        menuButton={null}
        view={view}
        onView={setView}
      />
      <main ref={main} className="ts" data-v={v} aria-label="Board">
        {[away, home].map((team) => (
          <TeamStories key={team.side} team={team} stories={rail.filter((story) => story.side === team.side)} />
        ))}
        <Board key={view} away={away} home={home} view={view} rail={rail} orders={game.orders} />
        {v === "2" ? (
          <aside className="pb-rail ts-matchup" aria-label="Matchup" style={{ "--barlow": barlow.style.fontFamily } as CSSProperties}>
            <Matchup away={away} home={home} />
          </aside>
        ) : null}
      </main>
      <TranscriptBar error={null} />
    </div>
  );
}

/** One team's own board. A player's storyline carries their number, so it's found by the number on the jersey. */
function TeamStories({ team, stories }: { team: LiveTeam; stories: readonly RailStory[] }) {
  const numbers = new Map(team.players.map((player) => [player.id, player.jersey]));
  return (
    <section
      className="pb-rail ts-board"
      data-side={team.side}
      aria-label={`${team.school} storylines`}
      style={{ "--barlow": barlow.style.fontFamily, "--team": team.color, "--on-team": team.onColor, "--team-text": team.textColor } as CSSProperties}
    >
      <header>
        <h2>{team.school}</h2>
        <span>{stories.length} storylines</span>
      </header>
      <ul data-stories>
        {stories.map((story) => (
          <li key={story.key} data-story data-check="story" data-story-player={story.playerId ?? undefined}>
            <b className="ts-no">{story.playerId ? numbers.get(story.playerId) : <i aria-hidden />}</b>
            <span>
              <StoryText story={story} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Both boards in the same type: it goes down to 13px, then each one's last storylines give up their support lines. All of them stay, and nothing scrolls. */
function fitStories(main: HTMLElement) {
  const boards = [...main.querySelectorAll<HTMLElement>(".ts-board")];
  const over = (board: HTMLElement) => board.scrollHeight > board.clientHeight + 1;
  for (const item of main.querySelectorAll("[data-brief]")) item.removeAttribute("data-brief");
  const most = main.dataset.v === "4" ? 18 : 16;
  for (let size = most; size >= 13; size -= 0.5) {
    main.style.setProperty("--told", `${size}px`);
    main.dataset.fit = String(size);
    if (!boards.some(over)) return;
  }
  for (const board of boards)
    for (const item of [...board.querySelectorAll<HTMLElement>("[data-story]")].reverse()) {
      if (!over(board)) break;
      item.setAttribute("data-brief", "");
    }
}
