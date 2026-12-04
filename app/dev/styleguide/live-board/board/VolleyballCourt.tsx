import { type BoardTeam, byNumber, type OpenTile } from "./mockBoard";
import { Barrier, Chip, NumberBlock, OpenFace, TeamBar, TeamLine } from "./parts";

// Volleyball, "Rotation", after the starting lineup coaches hand in: the six
// starters on the court in serving order (I right back, II right front, III
// middle front, IV left front, V left back, VI middle back; the spot on the
// court says which), the libero apart,
// then the bench in number order, with a solid team-color wall between the
// three. An open player grows in place (Jed, Dec 3): on the court their
// column gets wider and their row taller; on the bench their row becomes the
// big tile and the other rows get shorter, instantly. Nothing overlaps.

/** Heights in bench rows: each court row, the libero, and what an open tile adds. */
const COURT_ROW = 2.75;
const LIBERO = 2.2;
const GROW = 4;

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
  const isOpen = (j: string) => openPlayer?.jersey === j;
  const openSpot = rotation.find((s) => isOpen(s.jersey));
  const [openCol, openRow] = openSpot ? COURT[openSpot.label] : [0, 0];
  const cols = [1, 2, 3].map((c) => (c === openCol ? "minmax(0,1.6fr)" : "minmax(0,1fr)")).join(" ");
  const rows = [1, 2].map((r) => (r === openRow ? "minmax(0,1.8fr)" : "minmax(0,1fr)")).join(" ");
  const face = (j: string) => (open ? <OpenFace team={team} player={player(j)} newest={open.newest} className="h-full w-full" /> : null);
  const benchOpen = bench.some((p) => isOpen(p.jersey));
  return (
    <section className="flex min-h-0 flex-col border border-rule bg-surface" aria-label={`${team.school} ${team.mascot}`}>
      <TeamBar team={team} />
      <TeamLine team={team} />
      <p className="shrink-0 border-b-4 text-center text-body leading-snug text-slate" style={{ borderColor: team.color }}>
        Net
      </p>
      <div
        className="grid min-h-0 gap-1 p-1"
        style={{ gridTemplateColumns: cols, gridTemplateRows: rows, flexGrow: COURT_ROW * 2 + (openSpot ? GROW : 0), flexBasis: 0 }}
      >
        {rotation.map((s) => {
          const [col, row] = COURT[s.label];
          const place = { gridColumn: col, gridRow: row };
          return isOpen(s.jersey) ? (
            <div key={s.jersey} className="min-h-0 min-w-0" style={place}>
              {face(s.jersey)}
            </div>
          ) : (
            <Chip key={s.jersey} team={team} player={player(s.jersey)} label={player(s.jersey).position} stats={2} className="h-full" style={place} />
          );
        })}
      </div>
      <Barrier team={team} />
      {libero ? (
        <>
          <div className="flex min-h-0 p-1" style={{ flexGrow: isOpen(libero.jersey) ? GROW + 1 : LIBERO, flexBasis: 0 }}>
            {isOpen(libero.jersey) ? (
              face(libero.jersey)
            ) : (
              <Chip team={team} player={player(libero.jersey)} label="Libero" stats={3} className="h-full w-full" />
            )}
          </div>
          <Barrier team={team} />
        </>
      ) : null}
      <ol className="flex min-h-0 flex-col px-1" style={{ flexGrow: bench.length + (benchOpen ? GROW : 0), flexBasis: 0 }} aria-label="Bench">
        {bench.map((p) => (
          <li key={p.jersey} className="flex min-h-0" style={{ flexGrow: isOpen(p.jersey) ? GROW + 1 : 1, flexBasis: 0 }}>
            {isOpen(p.jersey) ? (
              face(p.jersey)
            ) : (
              <button
                type="button"
                aria-label={`Open ${p.first} ${p.last}`}
                className="flex w-full min-w-0 items-center gap-1.5 border-b border-rule/70 text-left text-body leading-none hover:bg-page"
              >
                <NumberBlock team={team} player={p} className="h-[90%] max-h-10 min-w-[2.4rem] text-lead" />
                <span className="min-w-0 flex-1 truncate py-0.5 leading-tight">
                  <span className="font-medium uppercase">{p.last}</span> <span className="text-slate">{p.first}</span>
                </span>
                <span className="shrink-0 text-slate">{p.position}</span>
                <span className="w-[4.5rem] shrink-0 pr-1 text-right tabular-nums">{p.lead[0].value} K/S</span>
              </button>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
