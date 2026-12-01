import { byNumber } from "@/lib/board/boardPlayer";
import { teamFill } from "@/lib/board/teamColor";
import type { BoardPlayer, BoardStory, BoardTeam, Side } from "@/lib/board/types";
import type { ScheduleGame } from "@/lib/schedule/types";

// =============================================================================
// The board's other three tabs (design: GameBoard): Roster, Schedule, Notes.
// Reference pages to glance at between plays. They scroll; the Board tab
// never does more than it must.
// =============================================================================

const SIDES: readonly Side[] = ["A", "H"];

function TeamBand({ team, children }: { team: BoardTeam; children: string }) {
  return (
    <div className="px-[.6em] py-[.3em] font-sb-cond text-[1em] font-bold tracking-[.05em]" style={teamFill(team)}>
      {team.name.toUpperCase()} · {children}
    </div>
  );
}

/** Both rosters by number, with how to say each name. */
export function RosterPanel({ players, teams }: { players: readonly BoardPlayer[]; teams: Record<Side, BoardTeam> }) {
  return (
    <div className="grid min-h-0 flex-1 grid-cols-2 gap-[.8em] overflow-auto p-[.6em]">
      {SIDES.map((side) => {
        const rows = players.filter((player) => player.side === side).sort(byNumber);
        return (
          <section key={side} className="min-w-0">
            <TeamBand team={teams[side]}>{`BY NUMBER · ${rows.length}`}</TeamBand>
            <table className="w-full border-collapse">
              <caption className="sr-only">{teams[side].name} roster</caption>
              <thead>
                <tr className="text-left font-sb-cond text-[1em] font-bold">
                  <th scope="col" className="w-[2.6em] border-b-2 border-sb-ink px-[.4em] py-[.3em]">#</th>
                  <th scope="col" className="border-b-2 border-sb-ink px-[.4em] py-[.3em]">Say it</th>
                  <th scope="col" className="border-b-2 border-sb-ink px-[.4em] py-[.3em]">Name</th>
                  <th scope="col" className="w-[4.4em] border-b-2 border-sb-ink px-[.4em] py-[.3em]">Pos</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((player) => (
                  <tr key={player.key} className="border-b border-sb-rule">
                    <td className="px-[.4em] py-[.2em] font-sb-cond text-[1.05em] font-bold">{player.no}</td>
                    <td className="px-[.4em] py-[.2em] text-sb-stamp">
                      {player.pron && (
                        <>
                          {player.pron.before}
                          <b>{player.pron.stressed}</b>
                          {player.pron.after}
                        </>
                      )}
                    </td>
                    <td className="px-[.4em] py-[.2em]">
                      {player.first} <b>{player.last.toUpperCase()}</b>
                    </td>
                    <td className="px-[.4em] py-[.2em]">{player.pos}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        );
      })}
    </div>
  );
}

/** "9/12" from "2026-09-12", read from the string so no time zone can move it a day. */
function shortDate(date: string): string {
  const [, month, day] = date.split("-");
  return `${Number(month)}/${Number(day)}`;
}

function resultOf(game: ScheduleGame): { text: string; lost: boolean } {
  if (game.teamScore === null || game.opponentScore === null) return { text: "", lost: false };
  const letter = game.teamScore > game.opponentScore ? "W" : game.teamScore < game.opponentScore ? "L" : "T";
  return { text: `${letter} ${game.teamScore}-${game.opponentScore}`, lost: letter === "L" };
}

function recordOf(games: readonly ScheduleGame[]): string {
  let wins = 0;
  let losses = 0;
  for (const game of games) {
    if (game.teamScore === null || game.opponentScore === null) continue;
    if (game.teamScore > game.opponentScore) wins += 1;
    else if (game.teamScore < game.opponentScore) losses += 1;
  }
  return wins + losses > 0 ? `${wins}-${losses}` : "NO RESULTS YET";
}

/** Each team's season so far, from the schedule it uploaded. */
export function SchedulePanel({ schedules, teams }: { schedules: Record<Side, readonly ScheduleGame[]>; teams: Record<Side, BoardTeam> }) {
  return (
    <div className="grid min-h-0 flex-1 grid-cols-2 gap-[.8em] overflow-auto p-[.6em]">
      {SIDES.map((side) => {
        const games = schedules[side];
        return (
          <section key={side} className="min-w-0">
            <TeamBand team={teams[side]}>{recordOf(games)}</TeamBand>
            {games.length === 0 ? (
              <p className="m-0 px-[.4em] py-[.6em] text-sb-board-2">No schedule uploaded for {teams[side].name}. Add one on the team&apos;s page.</p>
            ) : (
              <table className="w-full border-collapse">
                <caption className="sr-only">{teams[side].name} schedule</caption>
                <tbody>
                  {games.map((game) => {
                    const result = resultOf(game);
                    return (
                      <tr key={`${game.date}-${game.opponent}`} className="border-b border-sb-rule">
                        <td className="w-[4em] px-[.4em] py-[.25em] font-sb-mono">{shortDate(game.date)}</td>
                        <td className="px-[.4em] py-[.25em]">
                          {game.site === "A" ? "at " : game.site === "N" ? "vs. " : ""}
                          {game.opponent}
                        </td>
                        <td className={`px-[.4em] py-[.25em] text-right font-bold ${result.lost ? "text-sb-stamp" : "text-sb-board"}`}>{result.text}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** Every storyline as a full sentence, then every note the announcer made about a player. */
export function NotesPanel({ stories, players, teams }: { stories: readonly BoardStory[]; players: readonly BoardPlayer[]; teams: Record<Side, BoardTeam> }) {
  const noted = players.filter((player) => player.facts.length > 0).sort(byNumber);
  return (
    <div className="min-h-0 max-w-[60em] flex-1 overflow-auto px-[.8em] py-[.6em]">
      <div className="font-sb-cond text-[1.4em] font-bold">All storylines, full sentences</div>
      {stories.length === 0 ? (
        <p className="mt-[.4em] mb-0 leading-[1.45] text-sb-board-2">No storylines for this game yet.</p>
      ) : (
        <ol className="mt-[.4em] mb-0 flex flex-col gap-[.5em] pl-[1.4em] leading-[1.45]">
          {stories.map((story) => (
            <li key={story.id}>
              <b>{story.headline}.</b> {story.sentence} <span className="font-sb-mono text-sb-board-2">({story.source})</span>
            </li>
          ))}
        </ol>
      )}
      {noted.length > 0 && (
        <>
          <div className="mt-[1em] font-sb-cond text-[1.4em] font-bold">Your notes on players</div>
          <ul className="mt-[.4em] mb-0 flex list-none flex-col gap-[.5em] p-0 leading-[1.45]">
            {noted.map((player) => (
              <li key={player.key}>
                <b>
                  #{player.no} {player.first} {player.last.toUpperCase()}
                </b>{" "}
                <span className="text-sb-board-2">({teams[player.side].name})</span>
                {player.facts.map((fact) => (
                  <div key={fact}>{fact}</div>
                ))}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
