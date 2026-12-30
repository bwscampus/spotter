import type { CSSProperties } from "react";
import { fullName, type GameResult, type LiveTeam } from "@/lib/live/board";
import { against, dayOf, lastFive, LAST, NEXT, nextTwo, played, tally } from "@/lib/live/prep/info";
import { namesTeam } from "@/lib/storylines/compute";
import { barlow } from "./font";
import { cn } from "@/lib/utils";
import "./prep.css";

// =============================================================================
// Each team's last five games and next two, along the bottom of the live screen
// under its own side (Jed, Dec 30). Always five places and two, the same for
// both teams and every sport: a game nobody scored says so, and a team without
// games says why in words, so a board never shows three here and five there.
// The next two are a button: it opens the team's whole schedule
// (../schedule.ts), drawn here and hidden.
// =============================================================================

const teamColors = (team: LiveTeam) => ({ "--team": team.color, "--on-team": team.onColor, "--team-text": team.textColor }) as CSSProperties;
const nameOf = (team: LiveTeam) => team.school || team.mascot;

/** "W 61-58", bold; "No score" when nobody typed it. */
const Result = ({ game }: { game: GameResult }) => (game.result ? <b data-won={game.result.startsWith("W") || undefined}>{game.result}</b> : <i>No score</i>);

/** The date is the first to go when a line is short of room, and goes whole. */
const Line = ({ game, last }: { game: GameResult; last?: boolean }) => (
  <li>
    {last ? <Result game={game} /> : null}
    <span>{against(game)}</span>
    <small>{last ? game.date : dayOf(game)}</small>
  </li>
);

/** TUNING, in letters: a longer opponent is in the narrow type, and one longer than that takes two lines. Both teams' strips go together. */
const LONG_OPPONENT = 17;
const TWO_LINES = 23;
/** How a list of games is set for its longest opponent: undefined, "narrow" or "tall". */
const fitOf = (games: readonly GameResult[]) => {
  const longest = Math.max(0, ...games.map((game) => against(game).length));
  return longest > TWO_LINES ? "tall" : longest > LONG_OPPONENT ? "narrow" : undefined;
};
export const gamesFit = (...teams: LiveTeam[]) => fitOf(teams.flatMap((team) => [...lastFive(team), ...nextTwo(team)]));

/** Whether there's anything to show: a schedule from either team. */
export const hasGames = (...teams: LiveTeam[]) => teams.some((team) => team.results.length > 0);

export function TeamGames({ team, them }: { team: LiveTeam; them: LiveTeam }) {
  const [last, next] = [lastFive(team), nextTwo(team)];
  const scored = last.flatMap((game) => game.result ?? []);
  const none = team.results.length === 0;
  return (
    <section className="pb-games" data-side={team.side} aria-label={`${nameOf(team)}: last five games and next two`} style={teamColors(team)}>
      <h3>
        Last {LAST}
        {scored.length ? <b>{tally(scored)}</b> : null}
      </h3>
      <ol data-last-five>
        {last.map((game, i) => (
          <Line key={i} game={game} last />
        ))}
        {last.length < LAST ? <li data-none>{none ? "No schedule yet" : last.length ? "No earlier games" : "No games played yet"}</li> : null}
      </ol>
      {none ? (
        <div className="pb-next">
          <h3>Next {NEXT}</h3>
          <p data-none>No schedule yet</p>
        </div>
      ) : (
        <button
          type="button"
          className="pb-next"
          data-schedule={team.side}
          aria-expanded="false"
          aria-label={`Next ${NEXT} games for ${nameOf(team)}. Opens the full schedule.`}
        >
          <h3>
            Next {NEXT}
            <u>Full schedule</u>
          </h3>
          <ol data-next-two>
            {next.map((game, i) => (
              <Line key={i} game={game} />
            ))}
            {next.length < NEXT ? <li data-none>{next.length ? "Then no more games" : "No games after this one"}</li> : null}
          </ol>
        </button>
      )}
      <Schedule team={team} them={them} />
    </section>
  );
}

/** Both teams' schedules over a board that shows its own games (an uploaded one), each over its team's half. */
export const Schedules = ({ left, right }: { left: LiveTeam; right: LiveTeam }) => (
  <div className="pb-vars pb-over" style={{ "--barlow": barlow.style.fontFamily } as CSSProperties}>
    {[left, right].map((team) => (
      <div key={team.side} style={teamColors(team)}>
        <Schedule team={team} them={team === left ? right : left} />
      </div>
    ))}
  </div>
);

/** TUNING: the most games down one column. */
const DOWN = 18;

function Schedule({ team, them }: { team: LiveTeam; them: LiveTeam }) {
  const games = team.results;
  if (!games.length) return null;
  const across = Math.ceil(games.length / DOWN);
  const record = tally(played(team).map((game) => game.result!));
  return (
    <section
      hidden
      data-schedule-panel={team.side}
      data-names={fitOf(games)}
      className="pb-schedule"
      aria-label={`${fullName(team)} schedule`}
      style={{ "--across": across, "--down": Math.ceil(games.length / across) } as CSSProperties}
    >
      <header>
        <h3>{nameOf(team)} schedule</h3>
        {played(team).length ? <span>{team.record ?? record}</span> : null}
        <button type="button" data-schedule-close aria-label={`Close the ${nameOf(team)} schedule`}>
          ×
        </button>
      </header>
      <ol>
        {games.map((game, i) => (
          <li key={i} data-today={game.today || undefined} data-meeting={(!game.today && namesTeam(game.opponent, them)) || undefined}>
            <small>{dayOf(game)}</small>
            <span className={cn(game.league && "font-semibold")}>{against(game)}</span>
            {game.today ? <b>Today</b> : game.result ? <Result game={game} /> : game.when === "past" ? <i>No score</i> : null}
          </li>
        ))}
      </ol>
      <p>
        {[
          games.some((game) => game.league) ? "Bold: league game." : "",
          games.some((game) => !game.today && namesTeam(game.opponent, them)) ? `Marked: another game against ${nameOf(them)}.` : "",
        ]
          .filter(Boolean)
          .join(" ")}
      </p>
    </section>
  );
}
