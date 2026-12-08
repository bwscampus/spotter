import { cn } from "@/lib/utils";
import { type BoardPlayer, type BoardTeam, type OpenTile, type Slot } from "./mockBoard";
import { Chip, OpenFace, TeamBar } from "./parts";

// Ice hockey, "Line chart", after the line charts hockey broadcasters fill in
// at the rink: four forward lines (LW, C, RW), three defense pairs, then the
// goalies, starter first. An open player takes over their line and the line
// grows taller; the other lines get a little shorter and drop their stat
// line. Linemates stay beside the open player as number and name. A solid
// team-color wall runs between lines. Nothing overlaps.

export function HockeyLines({ teams, open }: { teams: BoardTeam[]; open: OpenTile[] }) {
  return (
    <div className="grid h-full grid-cols-2 gap-2">
      {teams.map((team) => (
        <TeamLines key={team.key} team={team} open={open.find((t) => t.team === team.key) ?? null} />
      ))}
    </div>
  );
}

function TeamLines({ team, open }: { team: BoardTeam; open: OpenTile | null }) {
  const player = (j: string) => team.players.find((p) => p.jersey === j)!;
  const slots = team.slots ?? [];
  const groups = [...new Set(slots.map((s) => s.group))];
  const openGroup = open ? slots.find((s) => s.jersey === open.jersey)?.group : undefined;
  const rows = groups.map((g) => (g === openGroup ? "minmax(0, 2.4fr)" : "minmax(0, 1fr)")).join(" ");
  return (
    <section className="flex min-h-0 flex-col" aria-label={`${team.school} ${team.mascot}`}>
      <TeamBar team={team} right={`${team.record}, ${team.numbers?.[2]?.value ?? ""} PP%`} />
      {/* The team color shows through the gaps: a solid wall between lines (Jed, Dec 3). */}
      <div className="grid min-h-0 flex-1 gap-1 border-x-4 border-b-4 pt-1" style={{ gridTemplateRows: rows, background: team.color, borderColor: team.color }}>
        {groups.map((g) => {
          const line = slots.filter((s) => s.group === g);
          const openSlot = g === openGroup && open ? line.find((s) => s.jersey === open.jersey) : undefined;
          return (
            <div key={g} className="grid min-h-0 grid-cols-[2.6rem_minmax(0,1fr)] gap-1 bg-surface p-0.5">
              <span
                className="grid place-items-center text-lead font-medium"
                style={{ background: team.tint, color: "#0e1116", borderLeft: `4px solid ${team.color}` }}
              >
                {g}
              </span>
              {openSlot && open ? (
                <TakenOver team={team} open={player(openSlot.jersey)} newest={open.newest} mates={line.filter((s) => s !== openSlot)} player={player} />
              ) : (
                <div className={cn("grid min-h-0 gap-1", line.length === 3 ? "grid-cols-3" : "grid-cols-2")}>
                  {line.map((s) => (
                    <Chip key={s.jersey} team={team} player={player(s.jersey)} label={s.label} stats={3} className="h-full" />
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

function TakenOver({
  team,
  open,
  newest,
  mates,
  player,
}: {
  team: BoardTeam;
  open: BoardPlayer;
  newest: boolean;
  mates: Slot[];
  player: (j: string) => BoardPlayer;
}) {
  return (
    <div className="grid min-h-0 grid-cols-[minmax(0,1fr)_9rem] gap-1">
      <OpenFace team={team} player={open} newest={newest} />
      <div className="grid min-h-0 gap-1" style={{ gridTemplateRows: `repeat(${mates.length}, minmax(0, 1fr))` }}>
        {mates.map((s) => (
          <Chip key={s.jersey} team={team} player={player(s.jersey)} label={s.label} className="h-full" />
        ))}
      </div>
    </div>
  );
}
