import type { CSSProperties } from "react";
import { barlow } from "@/components/live/prep/font";
import { chipText } from "@/components/live/prep/numbers";
import { ByQuarter, InfoRows, Matchup, StoryText } from "@/components/live/prep/pieces";
import { fullName } from "@/lib/live/board";
import { viewOf } from "@/lib/live/layouts";
import { alone, compared } from "@/lib/live/prep/compare";
import { ownBoxes } from "@/lib/live/prep/ownBoxes";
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
    // The averages are in the matchup beside the storylines.
    const league = team.numbers.find((n) => n.label === "League")?.value;
    const line = [league && `${league} league`, ...alone(team, side === "away" ? game.home : game.away), team.streak, team.coach && `Coach ${team.coach}`]
      .filter(Boolean)
      .join(" · ");
    const own = ownBoxes(team, game.sport, null, compared(game.away, game.home, game.sport), true);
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
            <div>
              {storiesOn(game.rail, side).length ? (
                <ol data-print-stories data-columns="li">
                  {storiesOn(game.rail, side).map((story) => (
                    <li key={story.key}>
                      <StoryText story={story} />
                    </li>
                  ))}
                </ol>
              ) : null}
              {own.length ? (
                <div className="pp-own" data-print-own>
                  {own.map((info) => (
                    <section key={info.key}>
                      <h3>{info.title}</h3>
                      <InfoRows info={info} />
                    </section>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="pp-matchup">
              <Matchup away={game.away} home={game.home} sport={game.sport} />
              <ByQuarter away={game.away} home={game.home} sport={game.sport} />
            </div>
          </div>
          <div className="pp-sections" data-columns={view === "rows" ? ".pp-lead, .pp-lead + div > article" : undefined}>
            {teamPage(game, side).map((section) => (
              <SectionBlock key={section.key} section={section} rows={view === "rows"} />
            ))}
          </div>
        </div>
      </Sheet>
    );
  });
}

function SectionBlock({ section, rows }: { section: PrintSection; rows: boolean }) {
  // In columns, the heading is one block with the first player: Safari has no other way to keep them together.
  const [first, ...rest] = section.players;
  return (
    <section data-print-section={section.key} data-first={section.first || undefined} style={{ "--n": section.players.length } as CSSProperties}>
      {rows ? (
        <div className="pp-lead">
          <h3>{section.name}</h3>
          {first ? <Player entry={first} /> : null}
        </div>
      ) : (
        <h3>{section.name}</h3>
      )}
      <div>
        {(rows ? rest : section.players).map((entry) => (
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
          {/* The longest piece that can't break, so a long name is set smaller before it runs into the numbers (board.css). */}
          <h4 style={{ "--len": Math.max(...player.last.split(/(?<=-)|\s/).map((piece) => piece.length)) } as CSSProperties}>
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
