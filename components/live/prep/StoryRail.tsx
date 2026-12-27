"use client";

import { useEffect, useLayoutEffect, useRef, type CSSProperties } from "react";
import type { LiveTeam } from "@/lib/live/board";
import { matchup } from "@/lib/live/prep/info";
import type { LiveStory, RailStory } from "@/lib/storylines/types";
import { barlow } from "./font";
import "./prep.css";

// Football's left rail (Jed, Dec 22; every other sport has ./StoryBoards.tsx): every pinned storyline as one bold
// sentence with its short support, then the two teams side by side. A click
// checks a storyline off (../checkOff.ts); a player's are lit while their tile
// is open (../lightStories.ts). Nothing scrolls (Jed, Dec 23) and no storyline
// is left out: when it's all too much for the window, it tightens, then the
// matchup gives way, then the support lines (each is still on its player).

const sentence = (headline: string) => (/[.!?]$/.test(headline) ? headline : `${headline}.`);

/** A storyline as plain text, as StoryText draws it. */
export const storyWords = ({ headline, support }: Pick<LiveStory, "headline" | "support">) => [sentence(headline), support].filter(Boolean).join(" ");

/** Its words with every score and record ("8-0", "61-58") kept on one line. */
const whole = (text: string) =>
  text.split(/(\d+(?:-\d+)+)/).map((part, i) =>
    i % 2 ? (
      <span key={i} className="whitespace-nowrap">
        {part}
      </span>
    ) : (
      part
    ),
  );

/** A storyline's words, the same on the rail, on an open player and on paper. */
export function StoryText({ story }: { story: Pick<LiveStory, "headline" | "support"> }) {
  return (
    <>
      <b>{whole(sentence(story.headline))}</b>
      {story.support ? <span data-support> {whole(story.support)}</span> : null}
    </>
  );
}

/** How far down it goes (prep.css, data-fit). */
const LAST_FIT = 6;
function fitRail(rail: HTMLElement) {
  const list = rail.querySelector<HTMLElement>("[data-stories]");
  if (list) list.style.zoom = "";
  for (let fit = 0; fit <= LAST_FIT; fit++) {
    rail.dataset.fit = String(fit);
    if (rail.scrollHeight <= rail.clientHeight + 1) return;
  }
  // Only a window far shorter than a laptop's: drawn smaller, like a team's panel, sooner than scrolled or cut.
  if (list) list.style.zoom = String(Math.max(0.1, 1 - (rail.scrollHeight - rail.clientHeight) / list.offsetHeight));
}

export function StoryRail({ away, home, rail }: { away: LiveTeam; home: LiveTeam; rail: readonly RailStory[] }) {
  const root = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (root.current) fitRail(root.current);
  });
  useEffect(() => {
    const el = root.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(() => fitRail(el));
    watch.observe(el);
    // Words measured in a stand-in font can wrap differently once ours arrives.
    void document.fonts?.ready.then(() => fitRail(el));
    return () => watch.disconnect();
  }, []);
  return (
    <aside ref={root} className="pb-rail" aria-label="Storylines and matchup" style={{ "--barlow": barlow.style.fontFamily } as CSSProperties}>
      {rail.length ? (
        <>
          <h2 className="pb-band">Storylines</h2>
          <ul data-stories className="pb-stories">
            {rail.map((story) => (
              <li key={story.key} data-story data-check="story" data-story-player={story.playerId ?? undefined}>
                <i aria-hidden style={{ background: story.side === "both" ? "#0e1116" : (story.side === "away" ? away : home).color }} />
                <span>
                  <StoryText story={story} />
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <Matchup away={away} home={home} />
    </aside>
  );
}

/** The two teams side by side: what both schedules say. */
export function Matchup({ away, home }: { away: LiveTeam; home: LiveTeam }) {
  const rows = matchup(away, home);
  if (!rows.length) return null;
  return (
    <>
      <h2 className="pb-band">Matchup</h2>
      <table className="pb-matchup">
        <thead>
          <tr>
            <td />
            {[away, home].map((team) => (
              <th key={team.side} scope="col" style={{ borderColor: team.color }}>
                {team.school}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <th scope="row">{row.label}</th>
              <td>{row.away}</td>
              <td>{row.home}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
