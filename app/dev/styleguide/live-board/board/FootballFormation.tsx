import { type BoardTeam, type OpenTile, type Slot } from "./mockBoard";
import { Barrier, Chip, OpenFace, TeamBar } from "./parts";

// Football B, "Formation", after the formation spotting charts broadcasters
// build, drawn bottom to top (Jed, Dec 3): the team with the ball at the
// bottom in its base formation, facing up at the other team's defense across
// the line of scrimmage. Backups, kickers and returners run along a strip at
// each team's outer edge, with a solid team-color wall between the strip and
// the field. An open player grows in place (Jed, Dec 3): their row gets
// taller and their spot spreads into the empty spots beside it (on the line,
// where there are none, their column gets wider), instantly. A long LAST name
// may drop to 16px, as on the unit boxes. A player who isn't on the field
// opens in their team's strip. When the ball changes hands, the teams swap.

/** Each spot: distance from the line of scrimmage (0 = on it) and its column, left to right as the offense sees it. */
const SPOTS: Record<"offense" | "defense", Record<string, [number, number][]>> = {
  offense: {
    X: [[0, 1]],
    LT: [[0, 2]],
    LG: [[0, 3]],
    C: [[0, 4]],
    RG: [[0, 5]],
    RT: [[0, 6]],
    TE: [[0, 7]],
    Z: [[0, 8]],
    H: [[1, 2]],
    QB: [[1, 4]],
    RB: [[2, 4]],
  },
  defense: {
    CB: [
      [0, 1],
      [0, 8],
    ],
    DE: [
      [0, 3],
      [0, 6],
    ],
    DT: [
      [0, 4],
      [0, 5],
    ],
    WLB: [[1, 2]],
    MLB: [[1, 4]],
    SLB: [[1, 7]],
    FS: [[2, 3]],
    SS: [[2, 6]],
  },
};
const COLUMNS = 8;
/** How much taller an open player's row is than a resting one. */
const OPEN_ROW = 1.8;

type Placed = { slot: Slot; depth: number; col: number };

export function FootballFormation({ teams, open, ball }: { teams: BoardTeam[]; open: OpenTile[]; ball: string }) {
  const offense = teams.find((t) => t.key === ball)!;
  const defense = teams.find((t) => t.key !== ball)!;
  const openFor = (t: BoardTeam) => open.find((o) => o.team === t.key) ?? null;
  const d = place(defense, "defense");
  const o = place(offense, "offense");
  return (
    <div className="flex h-full flex-col">
      <div className="flex min-h-0 flex-1 flex-col border border-rule bg-surface">
        <TeamBar team={defense} right={`Defense, ${defense.record}`} />
        <Strip team={defense} slots={d.rest} placed={d.placed} open={openFor(defense)} />
        <Barrier team={defense} />
        {/* Defense: deepest row at the top, down to the line. */}
        {[2, 1, 0].map((depth) => (
          <Row key={`d${depth}`} team={defense} spots={d.placed.filter((p) => p.depth === depth)} open={openFor(defense)} />
        ))}
        {/* The line of scrimmage carries who has the ball and the one press that flips it (Tab too). */}
        <div className="flex shrink-0 items-center gap-2 px-2" aria-label="Line of scrimmage">
          <span className="h-0 flex-1 border-t-4 border-dashed border-ink/70" />
          <span className="size-3 rounded-full" style={{ background: offense.color }} aria-hidden />
          <p className="text-body">
            <span className="font-medium" style={{ color: offense.textColor }}>
              {offense.mascot}
            </span>{" "}
            have the ball
          </p>
          <button type="button" className="min-h-8 border border-edge bg-surface px-3 text-body hover:bg-page">
            Switch (Tab)
          </button>
          <span className="h-0 flex-1 border-t-4 border-dashed border-ink/70" />
        </div>
        {/* Offense: on the line first, back to the deepest row at the bottom. */}
        {[0, 1, 2].map((depth) => (
          <Row key={`o${depth}`} team={offense} spots={o.placed.filter((p) => p.depth === depth)} open={openFor(offense)} />
        ))}
        <Barrier team={offense} />
        <Strip team={offense} slots={o.rest} placed={o.placed} open={openFor(offense)} />
        <TeamBar team={offense} right={`Offense, ${offense.record}`} />
      </div>
    </div>
  );
}

/** Starters at their spots; everyone else in the unit, and the kickers and returners, goes to the strip. */
function place(team: BoardTeam, unit: "offense" | "defense"): { placed: Placed[]; rest: Slot[] } {
  const slots = (team.slots ?? []).filter((s) => s.unit === unit);
  const used = new Map<string, number>();
  const placed: Placed[] = [];
  const rest: Slot[] = [];
  for (const slot of slots) {
    const spots = slot.starter ? SPOTS[unit][slot.label] : undefined;
    const k = used.get(slot.label) ?? 0;
    if (spots && spots[k]) {
      used.set(slot.label, k + 1);
      placed.push({ slot, depth: spots[k][0], col: spots[k][1] });
    } else rest.push(slot);
  }
  const special = (team.slots ?? []).filter((s) => ["K/P", "KR/PR"].includes(s.group) && !slots.includes(s));
  return { placed, rest: [...special, ...rest] };
}

/** Where an open spot goes: into the empty spots beside it, up to three columns, nearest first. */
function openSpan(col: number, taken: Set<number>): [number, number] {
  let lo = col;
  let hi = col;
  while (hi - lo < 2) {
    const right = hi + 1 <= COLUMNS && !taken.has(hi + 1);
    const left = lo - 1 >= 1 && !taken.has(lo - 1);
    if (left && (!right || col - lo <= hi - col)) lo--;
    else if (right) hi++;
    else break;
  }
  return [lo, hi];
}

function Row({ team, spots, open }: { team: BoardTeam; spots: Placed[]; open: OpenTile | null }) {
  const player = (j: string) => team.players.find((p) => p.jersey === j)!;
  const openSpot = spots.find((s) => s.slot.jersey === open?.jersey);
  const [lo, hi] = openSpot ? openSpan(openSpot.col, new Set(spots.map((s) => s.col))) : [0, 0];
  // With no empty spot beside it (the line), the open spot's own column gets wider instead.
  const cols = Array.from({ length: COLUMNS }, (_, i) => (openSpot && lo === hi && i + 1 === lo ? "minmax(0,2.2fr)" : "minmax(0,1fr)")).join(" ");
  return (
    <div className="grid min-h-0 gap-1 px-1 py-0.5" style={{ gridTemplateColumns: cols, flexGrow: openSpot ? OPEN_ROW : 1, flexBasis: 0 }}>
      {spots.map(({ slot, col }) =>
        slot === openSpot?.slot && open ? (
          <div key={slot.jersey} className="min-h-0 min-w-0" style={{ gridColumn: `${lo} / ${hi + 1}`, gridRow: 1 }}>
            <OpenFace team={team} player={player(slot.jersey)} newest={open.newest} className="h-full w-full" />
          </div>
        ) : (
          <Chip
            key={`${slot.label}-${col}`}
            team={team}
            player={player(slot.jersey)}
            label={slot.label}
            stats={1}
            minName={16}
            maxName={21}
            className="h-full"
            style={{ gridColumn: col, gridRow: 1 }}
          />
        ),
      )}
    </div>
  );
}

/** Backups, kickers and returners as number and name. A player of this team who isn't on the field opens here. */
function Strip({ team, slots, placed, open }: { team: BoardTeam; slots: Slot[]; placed: Placed[]; open: OpenTile | null }) {
  const player = (j: string) => team.players.find((p) => p.jersey === j)!;
  const offField = open && !placed.some((p) => p.slot.jersey === open.jersey) ? player(open.jersey) : null;
  return (
    <div className="flex shrink-0 gap-2 px-1 py-0.5">
      {offField && open ? <OpenFace team={team} player={offField} newest={open.newest} className="h-[9rem] w-[26rem] shrink-0" /> : null}
      <ul
        className="flex h-[3.2rem] min-w-0 flex-1 flex-wrap content-start gap-x-3 overflow-hidden text-body leading-[1.6rem]"
        aria-label={`${team.mascot} backups and specialists`}
      >
        {slots.map((s, i) => (
          <li key={`${s.jersey}-${i}`} className="whitespace-nowrap">
            <span className="text-slate">{s.label}</span>{" "}
            <span className="font-medium tabular-nums" style={{ color: team.textColor }}>
              {s.jersey}
            </span>{" "}
            {player(s.jersey).last}
          </li>
        ))}
      </ul>
    </div>
  );
}
