import { type BoardTeam, byNumber, type OpenTile } from "./mockBoard";
import { Chip, NumberBlock, OpenFace, TeamBar, TeamNumbers } from "./parts";

// Volleyball, "Rotation", after the starting lineup coaches hand in: the six
// starters on the court in serving order (I right back, II right front, III
// middle front, IV left front, V left back, VI middle back; the spot on the
// court says which), the libero apart,
// then the bench in number order. Each team keeps a fixed space at the bottom:
// its numbers at rest, the open player when one is open. Nothing moves.

/** Court spots, net at the top: front row IV III II, back row V VI I. */
const COURT: Record<string, [number, number]> = { IV: [1, 1], III: [2, 1], II: [3, 1], V: [1, 2], VI: [2, 2], I: [3, 2] };

export function VolleyballCourt({ teams, open }: { teams: BoardTeam[]; open: OpenTile[] }) {
  return (
    <div className="grid h-full grid-cols-2 gap-2">
      {teams.map((team) => (
        <TeamCourt key={team.key} team={team} open={open.find((t) => t.team === team.key) ?? null} />
      ))}
    </div>
  );
}

function TeamCourt({ team, open }: { team: BoardTeam; open: OpenTile | null }) {
  const player = (j: string) => team.players.find((p) => p.jersey === j)!;
  const slots = team.slots ?? [];
  const rotation = slots.filter((s) => s.group === "rotation");
  const libero = slots.find((s) => s.group === "libero");
  const bench = slots
    .filter((s) => s.group === "bench")
    .map((s) => player(s.jersey))
    .sort(byNumber);
  const openPlayer = open ? player(open.jersey) : null;
  return (
    <section className="flex min-h-0 flex-col border border-rule bg-surface" aria-label={`${team.school} ${team.mascot}`}>
      <TeamBar team={team} />
      <p className="shrink-0 border-b-4 text-center text-body leading-snug text-slate" style={{ borderColor: team.color }}>
        Net
      </p>
      <div className="grid h-[11rem] shrink-0 grid-cols-3 grid-rows-2 gap-1 p-1 min-[1400px]:h-[12.5rem]">
        {rotation.map((s) => {
          const [col, row] = COURT[s.label];
          return (
            <Chip
              key={s.jersey}
              team={team}
              player={player(s.jersey)}
              label={player(s.jersey).position}
              stats={2}
              isOpen={openPlayer?.jersey === s.jersey}
              className="h-full"
              style={{ gridColumn: col, gridRow: row }}
            />
          );
        })}
      </div>
      {libero ? (
        <div className="h-[4.4rem] shrink-0 px-1 pb-1">
          <Chip team={team} player={player(libero.jersey)} label="Libero" stats={3} isOpen={openPlayer?.jersey === libero.jersey} className="h-full w-full" />
        </div>
      ) : null}
      <ol className="flex min-h-0 flex-1 flex-col border-t border-rule px-1" aria-label="Bench">
        {bench.map((p) => (
          <li key={p.jersey} className="flex min-h-0 flex-1">
            <button
              type="button"
              aria-label={`Open ${p.first} ${p.last}`}
              className="flex w-full min-w-0 items-center gap-1.5 border-b border-rule/70 text-left text-body leading-none hover:bg-page"
              style={openPlayer?.jersey === p.jersey ? { background: team.tint, boxShadow: `inset 4px 0 0 ${team.color}` } : undefined}
            >
              <NumberBlock team={team} player={p} className="h-[90%] min-w-[2.4rem] text-lead" />
              <span className="min-w-0 flex-1 truncate py-0.5 leading-tight">
                <span className="font-medium uppercase">{p.last}</span> <span className="text-slate">{p.first}</span>
              </span>
              <span className="shrink-0 text-slate">{p.position}</span>
              <span className="w-[4.5rem] shrink-0 pr-1 text-right tabular-nums">{p.lead[0].value} K/S</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="h-[9.5rem] shrink-0 border-t-2 min-[1400px]:h-[11rem]" style={{ borderColor: team.color }}>
        {openPlayer && open ? <OpenFace team={team} player={openPlayer} newest={open.newest} className="h-full border-0" /> : <TeamNumbers team={team} />}
      </div>
    </section>
  );
}
