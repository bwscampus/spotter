import type { LiveTeam } from "@/lib/live/board";
import { matchup } from "@/lib/live/prep/info";
import type { LiveStory } from "@/lib/storylines/types";
import "./prep.css";

// What the board on screen and the one on paper both draw: a storyline's words, and the two teams side by side.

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

/** A storyline's words, the same on a storyline board, on an open player and on paper. */
export function StoryText({ story }: { story: Pick<LiveStory, "headline" | "support"> }) {
  return (
    <>
      <b>{whole(sentence(story.headline))}</b>
      {story.support ? <span data-support> {whole(story.support)}</span> : null}
    </>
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
