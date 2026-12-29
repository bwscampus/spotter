import type { CSSProperties } from "react";
import { barlow } from "@/components/live/prep/font";
import { chipText } from "@/components/live/prep/numbers";
import { Matchup, StoryText } from "@/components/live/prep/pieces";
import { fullName } from "@/lib/live/board";
import { viewOf } from "@/lib/live/layouts";
import { hasPrepBoard } from "@/lib/live/prep/sections";
import type { StatTable } from "@/lib/live/prep/stats";
import { BOARD_PAPER, teamPage, type PrintGame, type PrintPlayer, type PrintSection } from "@/lib/print/sheets";
import { storiesOn } from "@/lib/storylines/types";
import { GameLine, Sheet } from "./Sheet";
import "./board.css";

// The board on paper (Jed, Dec 22): one landscape page per team, never a
// second. Everything is in ems, so the page's one type size (Sheet's fit)
// brings a long roster down until it fits. No box or blank to fill in.

export function BoardPages({ game }: { game: PrintGame }) {
  const view = hasPrepBoard(game.sport) ? (viewOf(game.layout) ?? "boxes") : "rows";
  return (["away", "home"] as const).map((side) => {
    const team = game[side];
    const line = [...team.numbers.map((n) => `${n.value} ${n.label}`), team.streak, team.coach && `Coach ${team.coach}`].filter(Boolean).join(" · ");
    return (
      <Sheet key={side} {...BOARD_PAPER} max={15} min={2} fitKey={`${view}-${team.id}`} top={<GameLine game={game} />}>
        <div
          data-print-team={side}
          data-view={view}
          className="pp"
          style={{ "--team": team.color, "--on-team": team.onColor, "--team-text": team.textColor, "--barlow": barlow.style.fontFamily } as CSSProperties}
        >
          <header>
            <h2>{fullName(team)}</h2>
            {team.record ? <b>{team.record}</b> : null}
            <p>{line}</p>
          </header>
          <div className="pp-top">
            {storiesOn(game.rail, side).length ? (
              <ol data-print-stories>
                {storiesOn(game.rail, side).map((story) => (
                  <li key={story.key}>
                    <StoryText story={story} />
                  </li>
                ))}
              </ol>
            ) : null}
            <div className="pp-matchup">
              <Matchup away={game.away} home={game.home} />
            </div>
          </div>
          <div className="pp-sections">
            {teamPage(game, side).map((section) => (
              <SectionBlock key={section.key} section={section} />
            ))}
          </div>
        </div>
      </Sheet>
    );
  });
}

function SectionBlock({ section }: { section: PrintSection }) {
  return (
    <section data-print-section={section.key} data-first={section.first || undefined} style={{ "--n": section.players.length } as CSSProperties}>
      <h3>{section.name}</h3>
      <div>
        {section.players.map((entry) => (
          <Player key={entry.id} entry={entry} />
        ))}
      </div>
    </section>
  );
}

function Player({ entry }: { entry: PrintPlayer }) {
  const { player, position, spot, tables, other, stories, notes } = entry;
  const about = [player.first, position, player.grade, player.height, player.weight, tables.length ? null : player.hometown].filter(Boolean).join(" · ");
  return (
    <article data-print-player={player.id}>
      <div className="pp-who">
        <b className="pp-no">{player.jersey}</b>
        <div>
          <h4>
            {spot ? <small>{spot}. </small> : null}
            {player.last}
          </h4>
          <p>{about}</p>
          {player.respelling ? <em>{player.respelling}</em> : null}
        </div>
      </div>
      {tables.length || other ? (
        <div className="pp-stats">
          {tables.map((table, i) => (
            <Stats key={i} table={table} />
          ))}
          {other ? <p>{other}</p> : null}
        </div>
      ) : null}
      {stories.length || notes.length ? (
        <div className="pp-notes">
          {stories.map((story) => (
            <p key={story.number} className="pp-story">
              <b>{story.number}</b> {chipText(story.headline, player.last)}
            </p>
          ))}
          {notes.map((note, i) => (
            <p key={i}>{note}</p>
          ))}
        </div>
      ) : null}
    </article>
  );
}

function Stats({ table }: { table: StatTable }) {
  return (
    <table>
      <thead>
        <tr>
          <td />
          {table.cols.map((col, i) => (
            <th key={i} scope="col">
              {col.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {table.rows.map((row) => (
          <tr key={row.name}>
            <th scope="row">{row.name}</th>
            {row.cells.map((cell, i) => (
              <td key={i}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
