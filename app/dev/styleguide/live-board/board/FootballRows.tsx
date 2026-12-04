import { type BoardTeam, byNumber, type OpenTile } from "./mockBoard";
import { NumberBlock, OpenFace, TeamBar, TeamNumbers } from "./parts";

// Football C, "Number rows", after the number-order roster on the defense
// boards broadcasters build (and Jed's basketball prep board): every player
// on both teams in strict number order, two columns a team, starters with a
// filled number, position beside the name. No possession to switch. Each team
// keeps a fixed space at the top: its numbers at rest, the open player when
// one is open. The rows never move.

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
  const rows = Math.ceil(players.length / 2);
  return (
    <section className="flex min-h-0 flex-col border border-rule bg-surface" aria-label={`${team.school} ${team.mascot}`}>
      <TeamBar team={team} />
      <div className="h-[8.5rem] shrink-0 border-b-2 min-[1400px]:h-[10rem]" style={{ borderColor: team.color }}>
        {openPlayer && open ? <OpenFace team={team} player={openPlayer} newest={open.newest} className="h-full border-0" /> : <TeamNumbers team={team} />}
      </div>
      <ol className="grid min-h-0 flex-1 grid-flow-col grid-cols-2 gap-x-2 px-1" style={{ gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}>
        {players.map((p) => {
          const isOpen = openPlayer?.jersey === p.jersey;
          return (
            <li key={p.jersey} className="flex min-h-0">
              <button
                type="button"
                aria-label={`Open ${p.first} ${p.last}`}
                className="flex w-full min-w-0 items-center gap-1.5 border-b border-rule/70 text-left text-body leading-none hover:bg-page"
                style={isOpen ? { background: team.tint, boxShadow: `inset 4px 0 0 ${team.color}` } : undefined}
              >
                <NumberBlock team={team} player={p} className="h-[92%] min-w-[2.4rem] text-lead" />
                <span className="min-w-0 flex-1 truncate py-0.5 leading-tight">
                  <span className="font-medium uppercase">{p.last}</span> <span className="text-slate">{p.first}</span>
                </span>
                <span className="shrink-0 pr-1 text-slate">{p.position}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
