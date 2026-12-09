"use client";

import { useEffect, useRef } from "react";
import type { LiveTeam } from "@/lib/live/board";
import { storyLines, type Sheet } from "@/lib/live/sheet";
import type { LiveStory } from "@/lib/storylines/types";
import { fitStories } from "../stories";
import { SHEET_FONTS } from "./sheetFonts";

const LINE_PX = 26;

/** "Falcons Facts (Head Coach: Dana Whitfield; Record: 3-1)" */
function heading(team: LiveTeam): string {
  const about = [team.coach && `Head Coach: ${team.coach}`, team.record && `Record: ${team.record}`].filter(Boolean).join("; ");
  return `${team.mascot || team.school} Facts${about ? ` (${about})` : ""}`;
}

/**
 * A team's storylines in a box under its players, where the uploaded sheet has
 * them (Jed, Dec 7). Lit while their player's tile is open, whole lines only,
 * the same marks as the left column's (../stories.ts). Outlined in the team's color.
 */
export function SheetStories({ team, stories, sheet }: { team: LiveTeam; stories: readonly LiveStory[]; sheet: Sheet }) {
  const box = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const root = box.current;
    if (!root) return;
    const observer = new ResizeObserver(() => fitStories(root));
    observer.observe(root);
    for (const item of root.querySelectorAll("[data-stories] > [data-story]")) observer.observe(item);
    fitStories(root);
    return () => observer.disconnect();
  }, [stories]);
  if (!stories.length) return null;
  return (
    <div
      ref={box}
      className="mt-1.5 shrink-0 border-[3px] bg-surface px-2 py-1 text-[18px]"
      style={{ borderColor: team.color, fontFamily: SHEET_FONTS[sheet.fonts.stories], lineHeight: `${LINE_PX}px` }}
    >
      <p className="truncate font-bold underline underline-offset-2">{heading(team)}</p>
      <ul
        data-stories
        className="flex flex-col flex-wrap content-start overflow-hidden before:h-0 before:w-full before:shrink-0"
        style={{ height: `${storyLines(stories.map((s) => s.headline)) * LINE_PX}px` }}
      >
        {stories.map((story, i) => (
          <li
            key={story.key}
            data-story
            data-check="story"
            data-story-player={story.playerId ?? undefined}
            style={{ order: i * 2 }}
            className="w-full shrink-0 data-lit:bg-azure-50 data-lit:shadow-[inset_0.3rem_0_0_var(--sc-signal)]"
          >
            {story.headline}
          </li>
        ))}
      </ul>
    </div>
  );
}
