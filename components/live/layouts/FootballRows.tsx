import { byNumber, fullName, type LiveTeam } from "@/lib/live/board";
import { NoPlayers, NumberBlock, OpenFace, RestFace, TeamBar, TeamLine, Tile, type BoardProps } from "../parts";

// Football C, "Number rows", after the number-order roster on the defense
// boards broadcasters build and Jed's basketball prep board (mockup:
// app/dev/styleguide/live-board/board/FootballRows.tsx): every player on both
// teams in strict number order (00 before 0), in columns, starters with a
// filled number, the position beside the name. No possession to switch. The
// team's numbers sit on one line under its bar. An open player grows in place
// (Jed, Dec 3): their row becomes the big tile (flex-grow 6, by CSS on
// data-open) and the other rows in that column get shorter, instantly.

/** The most rows a column holds before the roster takes a third column (at 1280x800 a row is then still taller than its text with one open). */
const ROWS_PER_COLUMN = 22;

export function FootballRows({ away, home }: BoardProps) {
  return (
    <div className="grid h-full grid-cols-2 gap-2">
      <TeamRoster team={away} />
      <TeamRoster team={home} />
    </div>
  );
}

function TeamRoster({ team }: { team: LiveTeam }) {
  const players = [...team.players].sort(byNumber);
  const count = Math.min(3, Math.max(2, Math.ceil(players.length / ROWS_PER_COLUMN)));
  const per = Math.max(1, Math.ceil(players.length / count));
  const columns = Array.from({ length: count }, (_, c) => players.slice(c * per, (c + 1) * per));
  return (
    <section className="flex min-h-0 flex-col border border-rule bg-surface" aria-label={fullName(team)}>
      <TeamBar team={team} />
      <TeamLine stats={team.numbers} />
      {players.length ? (
        <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] gap-x-2 px-1" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}>
          {columns.map((column, c) => (
            <ol key={c} className="flex min-h-0 flex-col">
              {column.map((p) => (
                <Tile key={p.id} as="li" team={team} player={p} className="flex min-h-0 grow basis-0 overflow-hidden data-[open]:grow-6">
                  <RestFace
                    player={p}
                    className="flex w-full min-w-0 items-center gap-1.5 border-b border-rule/70 text-left text-body leading-none hover:bg-page"
                  >
                    <NumberBlock team={team} player={p} className="h-[92%] min-w-[2.4rem] text-lead" />
                    <span className="min-w-0 flex-1 truncate py-0.5 leading-tight">
                      <span className="font-medium uppercase">{p.last}</span> <span className="text-slate">{p.first}</span>
                    </span>
                    {p.position ? <span className="max-w-[7rem] shrink-0 truncate pr-1 text-slate">{p.position}</span> : null}
                  </RestFace>
                  <OpenFace team={team} player={p} />
                </Tile>
              ))}
            </ol>
          ))}
        </div>
      ) : (
        <NoPlayers team={team} />
      )}
    </section>
  );
}
