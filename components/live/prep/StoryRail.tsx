import type { CSSProperties } from "react";
import type { LiveTeam } from "@/lib/live/board";
import { matchup } from "@/lib/live/prep/info";
import type { LiveStory, RailStory } from "@/lib/storylines/types";
import { barlow } from "./font";
import "./prep.css";

// The live screen's left rail (Jed, Dec 22): every pinned storyline as one bold
// sentence with its short support, then the two teams side by side. A click
// checks a storyline off (../checkOff.ts); a player's are lit while their tile
// is open (../lightStories.ts). It scrolls before it ever leaves one out.

/** A storyline's words, the same on the rail, on an open player and on paper. */
export function StoryText({ story }: { story: Pick<LiveStory, "headline" | "support"> }) {
  return (
    <>
      <b>{/[.!?]$/.test(story.headline) ? story.headline : `${story.headline}.`}</b>
      {story.support ? ` ${story.support}` : null}
    </>
  );
}

export function StoryRail({ away, home, rail }: { away: LiveTeam; home: LiveTeam; rail: readonly RailStory[] }) {
  return (
    <aside className="pb-rail" aria-label="Storylines and matchup" style={{ "--barlow": barlow.style.fontFamily } as CSSProperties}>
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
