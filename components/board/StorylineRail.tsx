"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { teamFill } from "@/lib/board/teamColor";
import type { BoardStory, BoardTeam, Side } from "@/lib/board/types";

// =============================================================================
// The storylines rail, on the left of the board (design: GameBoard).
//
// Storylines are the biggest text on the board, and that is a product rule
// (docs/SPEC.md section 7): a headline is never smaller than the pronunciation
// in an open box. If the pinned ones don't all fit at that size, the rail
// shows as many as fit and a "+N more" line. It never shrinks them.
//
// How many fit is measured once, when the board is drawn or its size changes,
// never while a game is being called. The newest open player's storyline is
// lit by the writer, through data-on.
// =============================================================================

const GROUPS: ReadonlyArray<Side | "game"> = ["A", "H", "game"];

export function StorylineRail({ stories, teams }: { stories: readonly BoardStory[]; teams: Record<Side, BoardTeam> }) {
  const list = useRef<HTMLDivElement>(null);
  // How many storylines are drawn. Starts at all of them, then drops to what fits.
  const [fits, setFits] = useState(stories.length);

  useLayoutEffect(() => {
    const element = list.current;
    if (!element) return;
    const measure = () => {
      const rows = [...element.querySelectorAll<HTMLElement>("[data-story]")];
      const bottom = element.getBoundingClientRect().bottom;
      // Leave room for the "+N more" line when something has to be left out.
      const room = rows.filter((row) => row.getBoundingClientRect().bottom <= bottom).length;
      setFits(room === rows.length ? stories.length : Math.max(0, room - 1));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [stories]);

  const shown = stories.slice(0, Math.max(fits, 0));
  const more = stories.length - shown.length;

  return (
    <aside aria-label="Storylines" className="flex min-h-0 min-w-0 flex-col overflow-hidden border-[.12em] border-sb-ink">
      <div className="flex flex-none justify-between bg-sb-ink px-[.6em] py-[.3em] font-sb-cond text-[1em] font-bold tracking-[.06em] text-white">
        <span>STORYLINES</span>
        <span>{stories.length}</span>
      </div>
      {stories.length === 0 ? (
        <div className="flex flex-col gap-[.6em] px-[.7em] py-[.8em]">
          <div className="font-sb-cond text-[1.6em] leading-[1.1] font-bold">No storylines for this game yet</div>
          <p className="m-0 leading-[1.45] text-sb-board-2">The board works without them. Upload stats or add notes in Prep, and storylines show up here.</p>
        </div>
      ) : (
        <div ref={list} className="min-h-0 flex-1 overflow-hidden">
          {GROUPS.map((group) => {
            const rows = shown.filter((story) => story.about === group);
            if (rows.length === 0) return null;
            const heading = group === "game" ? "THE GAME" : teams[group].name.toUpperCase();
            return (
              <div key={group}>
                <div
                  className={`flex justify-between px-[.6em] py-[.15em] font-sb-cond text-[1em] font-bold tracking-[.05em] ${group === "game" ? "bg-sb-ink-2 text-white" : ""}`}
                  style={group === "game" ? undefined : teamFill(teams[group])}
                >
                  <span>{heading}</span>
                  <span>{rows.length}</span>
                </div>
                {rows.map((story) => (
                  <div
                    key={story.id}
                    data-story={story.playerKey ?? ""}
                    data-on="false"
                    className="border-b border-sb-rule px-[.6em] pt-[.3em] pb-[.35em] data-[on=true]:bg-sb-highlighter"
                  >
                    <div className="font-sb-cond text-[1.75em] leading-[1.08] font-bold">{story.headline}</div>
                    {story.detail && <div className="mt-[.1em] text-[1em] leading-[1.25] text-sb-ink-2">{story.detail}</div>}
                  </div>
                ))}
              </div>
            );
          })}
          {more > 0 && <div className="px-[.6em] py-[.3em] font-sb-cond text-[1em] font-bold text-sb-board-2">+{more} more in Notes</div>}
        </div>
      )}
    </aside>
  );
}
