import { type BoardPlayer, type BoardTeam, byNumber, type OpenTile } from "./mockBoard";
import { Barrier, NumberBlock, OpenFace, TeamBar, TeamLine } from "./parts";

// Baseball, "Lineup card", after the PA scorecard and broadcast scorebooks:
// the team's numbers on one line, the batting order one to nine with
// positions and AVG, HR and RBI, then the pitchers (the starter first) with
// W-L, ERA, IP and K, then the bench on two lines, with a solid team-color
// wall between the three. An open player grows in place (Jed, Dec 3): their
// row becomes the big tile and the other rows get shorter, instantly.

/** How much taller an open row is than a resting one. */
const OPEN_ROWS = 5;

const BAT = "grid-cols-[1.4rem_2.4rem_minmax(0,1fr)_2.4rem_repeat(3,3rem)]";
const PITCH = "grid-cols-[1.4rem_2.4rem_minmax(0,1fr)_repeat(4,3rem)]";

export function BaseballLineup({ teams, open }: { teams: BoardTeam[]; open: OpenTile[] }) {
  return (
    <div className="grid h-full grid-cols-2 gap-2">
      {teams.map((team) => (
        <TeamCard key={team.key} team={team} open={open.find((t) => t.team === team.key) ?? null} />
      ))}
    </div>
  );
}

function TeamCard({ team, open }: { team: BoardTeam; open: OpenTile | null }) {
  const player = (j: string) => team.players.find((p) => p.jersey === j)!;
  const slots = team.slots ?? [];
  const order = slots.filter((s) => s.group === "order");
  const pitchers = slots.filter((s) => s.group === "pitchers");
  const bench = slots
    .filter((s) => s.group === "bench")
    .map((s) => ({ p: player(s.jersey), pos: s.label }))
    .sort((a, b) => byNumber(a.p, b.p));
  const openPlayer = open ? player(open.jersey) : null;
  const isOpen = (p: BoardPlayer) => openPlayer?.jersey === p.jersey;
  const grow = (list: { jersey: string }[]) => list.length + (list.some((s) => s.jersey === openPlayer?.jersey) ? OPEN_ROWS - 1 : 0);
  const openFace = (p: BoardPlayer) => (open ? <OpenFace team={team} player={p} newest={open.newest} className="h-full" /> : null);
  const benchOpen = bench.find(({ p }) => isOpen(p));
  return (
    <section className="flex min-h-0 flex-col border border-rule bg-surface" aria-label={`${team.school} ${team.mascot}`}>
      <TeamBar team={team} />
      <TeamLine team={team} />
      <Head cols={BAT} labels={["", "#", "Batting", "Pos", "AVG", "HR", "RBI"]} />
      <ol className="flex min-h-0 flex-col" style={{ flexGrow: grow(order) }}>
        {order.map((s, i) => {
          const p = player(s.jersey);
          return (
            <li key={s.jersey} className="flex min-h-0" style={{ flexGrow: isOpen(p) ? OPEN_ROWS : 1, flexBasis: 0 }}>
              {isOpen(p) ? (
                openFace(p)
              ) : (
                <Line cols={BAT} team={team} player={p} lead={String(i + 1)} cells={[p.position.split("/")[0], ...p.lead.slice(0, 3).map((x) => x.value)]} />
              )}
            </li>
          );
        })}
      </ol>
      <Barrier team={team} />
      <Head cols={PITCH} labels={["", "#", "Pitchers", "W-L", "ERA", "IP", "K"]} />
      <ol className="flex min-h-0 flex-col" style={{ flexGrow: grow(pitchers) }}>
        {pitchers.map((s) => {
          const p = player(s.jersey);
          const line = p.position.includes("/") ? p.more : p.lead;
          return (
            <li key={s.jersey} className="flex min-h-0" style={{ flexGrow: isOpen(p) ? OPEN_ROWS : 1, flexBasis: 0 }}>
              {isOpen(p) ? openFace(p) : <Line cols={PITCH} team={team} player={p} lead={s.label} cells={line.slice(0, 4).map((x) => x.value)} />}
            </li>
          );
        })}
      </ol>
      <Barrier team={team} />
      {benchOpen ? (
        <div className="flex min-h-0 p-1" style={{ flexGrow: OPEN_ROWS, flexBasis: 0 }}>
          {openFace(benchOpen.p)}
        </div>
      ) : null}
      <ul className="flex h-[3.2rem] shrink-0 flex-wrap content-start gap-x-3 overflow-hidden px-1 text-body leading-[1.6rem]" aria-label="Bench">
        <li className="text-slate">Bench</li>
        {bench.map(({ p, pos }) => (
          <li key={p.jersey} className="whitespace-nowrap">
            <span className="font-medium tabular-nums" style={{ color: team.textColor }}>
              {p.jersey}
            </span>{" "}
            {p.last} <span className="text-slate">{pos}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Head({ cols, labels }: { cols: string; labels: string[] }) {
  return (
    <div className={`grid ${cols} shrink-0 items-baseline gap-x-1.5 border-b border-rule bg-page px-1 text-body leading-snug text-slate`}>
      {labels.map((l, i) => (
        <span key={i} className={i >= 3 ? "text-right" : i === 1 ? "text-center" : ""}>
          {l}
        </span>
      ))}
    </div>
  );
}

function Line({ cols, team, player, lead, cells }: { cols: string; team: BoardTeam; player: BoardPlayer; lead: string; cells: string[] }) {
  return (
    <button
      type="button"
      aria-label={`Open ${player.first} ${player.last}`}
      className={`grid w-full ${cols} items-center gap-x-1.5 border-b border-rule/70 px-1 text-left text-body leading-none hover:bg-page`}
    >
      <span className="text-slate tabular-nums">{lead}</span>
      <NumberBlock team={team} player={player} className="h-[90%] max-h-9 text-lead" />
      <span className="min-w-0 truncate py-0.5 leading-tight">
        <span className="font-medium uppercase">{player.last}</span> <span className="text-slate">{player.first}</span>
      </span>
      {cells.map((c, i) => (
        <span key={i} className="text-right tabular-nums">
          {c}
        </span>
      ))}
    </button>
  );
}
