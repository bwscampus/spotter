import type { LiveTeam } from "@/lib/live/board";
import { coachOf, type Coach } from "@/lib/live/prep/info";
import type { RailStory } from "@/lib/storylines/types";
import "./prep.css";

// The head coach, under the team's name (Jed, Dec 30): who they are, their record and years, then anything a storyline says about them.

/** Both teams' coaches, and the lines they take: the same under both names, so their players start at one height. */
export function coachesOf(away: LiveTeam, home: LiveTeam, rail: readonly RailStory[]): { away: Coach | null; home: Coach | null; lines: number } {
  const [a, h] = [coachOf(away, rail), coachOf(home, rail)];
  return { away: a, home: h, lines: !a && !h ? 0 : a?.more.length || h?.more.length ? 2 : 1 };
}

/** The head coach under the team's name: who, their record and how long they've been here, then what else is known. What doesn't fit drops whole. */
export function CoachLine({ coach, lines }: { coach: Coach | null; lines: number }) {
  return (
    <p className="pb-coach" data-lines={lines}>
      {coach ? (
        <>
          <span>
            <span>
              Coach <b>{coach.name}</b>
            </span>
            {[coach.record, coach.years].filter(Boolean).map((part) => (
              <span key={part}>{part}</span>
            ))}
          </span>
          {lines > 1 ? (
            <span>
              {coach.more.map((part) => (
                <span key={part}>{part}</span>
              ))}
            </span>
          ) : null}
        </>
      ) : (
        <i>No coach added</i>
      )}
    </p>
  );
}
