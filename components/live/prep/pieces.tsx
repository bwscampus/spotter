import { Fragment } from "react";
import type { LiveTeam } from "@/lib/live/board";
import { compared, quarters } from "@/lib/live/prep/compare";
import type { Info, MatchupRow } from "@/lib/live/prep/info";
import type { LiveStory } from "@/lib/storylines/types";
import "./prep.css";

// What the board on screen and the one on paper both draw: a storyline's words, the two teams side by side, and a team info box.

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

const head = (team: LiveTeam) => (
  <th key={team.side} scope="col" style={{ borderColor: team.color }}>
    {team.school}
  </th>
);

const row = ({ label, away, home }: MatchupRow) => (
  <tr key={label} data-compare>
    <th scope="row">{label}</th>
    <td>{away}</td>
    <td>{home}</td>
  </tr>
);

/** The two teams side by side: every number we have for both (lib/live/prep/compare.ts). */
export function Matchup({ away, home, sport }: { away: LiveTeam; home: LiveTeam; sport: string }) {
  const { rows, added } = compared(away, home, sport);
  if (!rows.length && !added.length) return null;
  return (
    <section data-matchup>
      <h2 className="pb-band">Matchup</h2>
      <table className="pb-matchup">
        <thead>
          <tr>
            <td />
            {[away, home].map(head)}
          </tr>
        </thead>
        <tbody>{rows.map(row)}</tbody>
        {added.length ? (
          <tbody data-added>
            <tr>
              <th scope="colgroup" colSpan={3}>
                Added up from player stats
              </th>
            </tr>
            {added.map(row)}
          </tbody>
        ) : null}
      </table>
    </section>
  );
}

/** More numbers than this, and a team's name takes a line of its own over them. */
const BESIDE = 5;

/** Both teams' score by quarter, each with its opponents'. */
export function ByQuarter({ away, home, sport }: { away: LiveTeam; home: LiveTeam; sport: string }) {
  const teams = { away, home };
  return quarters(away, home, sport).map((part, i) => {
    const across = Math.max(0, part.cols.length, ...part.rows.map((r) => r.cells.length));
    const over = across > BESIDE;
    return (
      <section key={i} data-quarters>
        <h2 className="pb-band">{part.title}</h2>
        {part.rows.length ? (
          <table className="pb-matchup pb-quarters">
            {part.cols.length ? (
              <thead>
                <tr>
                  {over ? null : <td />}
                  {part.cols.map((col, n) => (
                    <th key={n} scope="col">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
            ) : null}
            <tbody>
              {part.rows.map((r, n) => {
                const name = (
                  <th scope={over ? "colgroup" : "row"} colSpan={over ? across : undefined} style={{ borderLeftColor: teams[r.side].color }}>
                    {r.label}
                  </th>
                );
                const cells = Array.from({ length: across }, (_, c) => <td key={c}>{r.cells[c] ?? ""}</td>);
                return over ? (
                  <Fragment key={n}>
                    <tr>{name}</tr>
                    <tr>{cells}</tr>
                  </Fragment>
                ) : (
                  <tr key={n} data-first={part.rows[n - 1]?.side !== r.side || undefined}>
                    {name}
                    {cells}
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : null}
        {part.lines.map((line, n) => (
          <p key={n}>
            <b>{teams[line.side].school}</b> {line.text}
          </p>
        ))}
      </section>
    );
  });
}

/** What a team info box says: labels and values, then lines, then a table. On the board, a row there's no room for goes whole (prep.css). */
export function InfoRows({ info }: { info: Info }) {
  return (
    <dl>
      {info.rows.map(([label, value], i) => (
        <div key={`${label}-${i}`}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
      {info.lines?.map((line, i) => (
        <div key={`line-${i}`} data-line>
          <dd>{line}</dd>
        </div>
      ))}
      {(info.table ? [...(info.table.cols.length ? [info.table.cols] : []), ...info.table.rows] : []).map((cells, i) => (
        <div key={`row-${i}`} data-cells>
          <dt>{cells[0]}</dt>
          {cells.slice(1).map((cell, n) => (
            <dd key={n}>{cell}</dd>
          ))}
        </div>
      ))}
    </dl>
  );
}
