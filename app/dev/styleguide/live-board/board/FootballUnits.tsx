import { type BoardPlayer, type BoardTeam, type OpenTile, type Slot } from "./mockBoard";
import { Chip, GroupBar, OpenFace, TeamBar } from "./parts";

// Football A, "Unit boxes", after Jed's own spotting board and the two-deep
// offense and defense boards broadcasters use: one box per position group,
// starters first (filled number), then backups (outlined). The team with the
// ball shows its offense, the other team its defense; "Switch" (or Tab) flips
// both. An open player takes over its group's box; the rest of that group
// shrinks to a row of numbers and names at the bottom. No other box moves.
// A solid team-color wall runs between groups (Jed, Dec 3), and a long LAST
// name may drop to 16px here so it fits a box at 1280 wide (Jed, Dec 3).

type Group = { name: string; members: string[]; span: 2 | 4; cols: number };

const OFFENSE: { rows: string; groups: Group[] } = {
  rows: "2fr 2.4fr 1.2fr",
  groups: [
    { name: "OL", members: ["OL"], span: 4, cols: 4 },
    { name: "QB/RB", members: ["QB", "RB"], span: 2, cols: 2 },
    { name: "WR", members: ["WR"], span: 2, cols: 2 },
    { name: "TE K/P", members: ["TE", "K/P"], span: 4, cols: 4 },
  ],
};
const DEFENSE: { rows: string; groups: Group[] } = {
  rows: "2fr 2.4fr 1.2fr",
  groups: [
    { name: "DL", members: ["DL"], span: 4, cols: 4 },
    { name: "LB", members: ["LB"], span: 2, cols: 2 },
    { name: "DB", members: ["DB"], span: 2, cols: 2 },
    { name: "KR/PR", members: ["KR/PR"], span: 4, cols: 4 },
  ],
};

function slotsFor(team: BoardTeam, unit: string, members: string[]): Slot[] {
  const slots = (team.slots ?? []).filter((s) => s.unit === unit && members.includes(s.group));
  return [...slots.filter((s) => s.starter), ...slots.filter((s) => !s.starter)];
}

export function FootballUnits({ teams, open, ball }: { teams: BoardTeam[]; open: OpenTile[]; ball: string }) {
  return (
    <div className="flex h-full flex-col gap-1">
      <Possession teams={teams} ball={ball} />
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-2">
        {teams.map((team) => {
          const unit = team.key === ball ? "offense" : "defense";
          return <Half key={team.key} team={team} unit={unit} open={open.find((t) => t.team === team.key) ?? null} />;
        })}
      </div>
    </div>
  );
}

function Half({ team, unit, open }: { team: BoardTeam; unit: "offense" | "defense"; open: OpenTile | null }) {
  const layout = unit === "offense" ? OFFENSE : DEFENSE;
  const player = (j: string) => team.players.find((p) => p.jersey === j)!;
  return (
    <section className="flex min-h-0 flex-col" aria-label={`${team.school} ${team.mascot} ${unit}`}>
      <TeamBar team={team} right={`${unit === "offense" ? "Offense" : "Defense"}, ${team.record}`} />
      {/* The team color shows through the gaps: a solid wall between groups. */}
      <div
        className="grid min-h-0 flex-1 grid-cols-4 gap-1 border-x-4 border-b-4 pt-1"
        style={{ gridTemplateRows: layout.rows, background: team.color, borderColor: team.color }}
      >
        {layout.groups.map((g) => {
          const slots = slotsFor(team, unit, g.members);
          const openSlot = open ? slots.find((s) => s.jersey === open.jersey) : undefined;
          return (
            <div key={g.name} className="flex min-h-0 min-w-0 flex-col bg-surface px-1 pb-1" style={{ gridColumn: `span ${g.span}` }}>
              <GroupBar team={team} name={g.name} />
              {openSlot && open ? (
                <TakenOver
                  team={team}
                  open={player(openSlot.jersey)}
                  newest={open.newest}
                  others={slots.filter((s) => s !== openSlot).map((s) => player(s.jersey))}
                />
              ) : (
                <div
                  className="grid min-h-0 flex-1 gap-1 pt-1"
                  style={{ gridTemplateColumns: `repeat(${g.cols}, minmax(0, 1fr))`, gridAutoRows: "minmax(0, 1fr)" }}
                >
                  {slots.map((s, i) => (
                    <Chip
                      key={`${s.jersey}-${i}`}
                      team={team}
                      player={player(s.jersey)}
                      label={s.label.length <= 3 && s.label !== g.name ? s.label : undefined}
                      stats={2}
                      minName={16}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** The open player fills the group's box; the rest of the group is a row of numbers and names below it. */
function TakenOver({ team, open, newest, others }: { team: BoardTeam; open: BoardPlayer; newest: boolean; others: BoardPlayer[] }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1 pt-1">
      <OpenFace team={team} player={open} newest={newest} className="flex-1" />
      <ul className="flex h-[1.6rem] shrink-0 flex-wrap gap-x-3 overflow-hidden text-body leading-[1.6rem]">
        {others.map((p, i) => (
          <li key={`${p.jersey}-${i}`} className="whitespace-nowrap">
            <span className="font-medium tabular-nums" style={{ color: team.textColor }}>
              {p.jersey}
            </span>{" "}
            {p.last}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Who has the ball, and one press to flip both teams' units (Tab does it too). */
export function Possession({ teams, ball }: { teams: BoardTeam[]; ball: string }) {
  const has = teams.find((t) => t.key === ball)!;
  return (
    <div className="flex h-10 shrink-0 items-center gap-3 border border-rule bg-surface px-2">
      <span className="size-3 rounded-full" style={{ background: has.color }} aria-hidden />
      <p className="text-body">
        <span className="font-medium" style={{ color: has.textColor }}>
          {has.mascot}
        </span>{" "}
        have the ball
      </p>
      <button type="button" className="ml-auto min-h-8 border border-edge px-3 text-body hover:bg-page">
        Switch (Tab)
      </button>
    </div>
  );
}
