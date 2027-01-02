import type { LiveTeam } from "@/lib/live/board";
import { coachOf, type Coach } from "@/lib/live/prep/info";
import type { RailStory } from "@/lib/storylines/types";
import "./prep.css";

// The head coach, under the team's name (Jed, Dec 30): who they are, their record and years. What else is known shows only once
// their name is said (Jed, Jan 2): the line grows into a card, by an attribute flip (../coach.ts).

/** Both teams' coaches. `line`: either has one, so both teams keep the line and their players start at one height. */
export function coachesOf(away: LiveTeam, home: LiveTeam, rail: readonly RailStory[]): { away: Coach | null; home: Coach | null; line: boolean } {
  const [a, h] = [coachOf(away, rail), coachOf(home, rail)];
  return { away: a, home: h, line: Boolean(a || h) };
}

/** The head coach under the team's name: who, their record and how long they've been here. What doesn't fit the line drops whole. */
export function CoachLine({ coach, side }: { coach: Coach | null; side: LiveTeam["side"] }) {
  return (
    <div className="pb-coach" data-coach={coach ? side : undefined} data-more={coach?.more.length ? "" : undefined}>
      {coach ? (
        <>
          <p>
            <span>
              Coach <b>{coach.name}</b>
            </span>
            {[coach.record, coach.years].filter(Boolean).map((part) => (
              <span key={part}>{part}</span>
            ))}
          </p>
          {coach.more.length ? (
            <ul>
              {coach.more.map((part) => (
                <li key={part}>{part}</li>
              ))}
            </ul>
          ) : null}
        </>
      ) : (
        <i>No coach added</i>
      )}
    </div>
  );
}
