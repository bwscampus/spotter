import { type BoardTeam, byNumber, type OpenTile } from "./mockBoard";
import { NumberBlock, OpenFace, TeamBar, TeamLine } from "./parts";

// Football C, "Number rows", after the number-order roster on the defense
// boards broadcasters build (and Jed's basketball prep board): every player
// on both teams in strict number order, two columns a team, starters with a
// filled number, position beside the name. No possession to switch. The
// team's numbers sit on one line under its bar. An open player grows in place
// (Jed, Dec 3): their row becomes the big tile and the other rows in that
// column get shorter, instantly.

/** How much taller an open row is than a resting one. */
const OPEN_ROWS = 6;

export function FootballRows({ teams, open }: { teams: BoardTeam[]; open: OpenTile[] }) {
  return (
    <div className="grid h-full grid-cols-2 gap-2">
      {teams.map((team) => (
        <TeamRoster key={team.key} team={team} open={open.find((t) => t.team === team.key) ?? null} />
      ))}
    </div>
  );
}

function TeamRoster({ team, open }: { team: BoardTeam; open: OpenTile | null }) {
  const players = [...team.players].sort(byNumber);
  const openPlayer = open ? players.find((p) => p.jersey === open.jersey) : undefined;
  const half = Math.ceil(players.length / 2);
  const columns = [players.slice(0, half), players.slice(half)];
  return (
    <section className="flex min-h-0 flex-col border border-rule bg-surface" aria-label={`${team.school} ${team.mascot}`}>
      <TeamBar team={team} />
      <TeamLine team={team} />
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-x-2 px-1">
        {columns.map((col, c) => (
          <ol key={c} className="flex min-h-0 flex-col" start={c * half + 1}>
            {col.map((p) => {
              const isOpen = openPlayer?.jersey === p.jersey;
              return (
                <li key={p.jersey} className="flex min-h-0" style={{ flexGrow: isOpen ? OPEN_ROWS : 1, flexBasis: 0 }}>
                  {isOpen && open ? (
                    <OpenFace team={team} player={p} newest={open.newest} className="h-full w-full" />
                  ) : (
                    <button
                      type="button"
                      aria-label={`Open ${p.first} ${p.last}`}
                      className="flex w-full min-w-0 items-center gap-1.5 border-b border-rule/70 text-left text-body leading-none hover:bg-page"
                    >
                      <NumberBlock team={team} player={p} className="h-[92%] min-w-[2.4rem] text-lead" />
                      <span className="min-w-0 flex-1 truncate py-0.5 leading-tight">
                        <span className="font-medium uppercase">{p.last}</span> <span className="text-slate">{p.first}</span>
                      </span>
                      <span className="shrink-0 pr-1 text-slate">{p.position}</span>
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        ))}
      </div>
    </section>
  );
}
