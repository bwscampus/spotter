import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { Possession } from "./FootballUnits";
import { type BoardPlayer, type BoardTeam, type OpenTile, type Slot } from "./mockBoard";
import { LastName, NumberBlock, OpenFace, TeamBar, TeamNumbers } from "./parts";

// Football B, "Formation", after the formation spotting charts broadcasters
// build: the team with the ball lines up in its base formation facing the
// other team's defense across the line of scrimmage, starters at their spots.
// Backups, kickers and returners run along a strip under each side. Each side
// keeps a fixed space at the bottom: the team's numbers at rest, the open
// player when one is open. Nothing on the field moves.

/** Distance from the line of scrimmage (0 = on it) and the row, top to bottom, for each spot. */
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

export function FootballFormation({ teams, open, ball }: { teams: BoardTeam[]; open: OpenTile[]; ball: string }) {
  return (
    <div className="flex h-full flex-col gap-1">
      <Possession teams={teams} ball={ball} />
      <div className="grid min-h-0 flex-1 grid-cols-2">
        {teams.map((team, side) => (
          <Side
            key={team.key}
            team={team}
            unit={team.key === ball ? "offense" : "defense"}
            left={side === 0}
            open={open.find((t) => t.team === team.key) ?? null}
          />
        ))}
      </div>
    </div>
  );
}

function Side({ team, unit, left, open }: { team: BoardTeam; unit: "offense" | "defense"; left: boolean; open: OpenTile | null }) {
  const player = (j: string) => team.players.find((p) => p.jersey === j)!;
  const slots = (team.slots ?? []).filter((s) => s.unit === unit);
  const used = new Map<string, number>();
  const placed: { slot: Slot; col: number; row: number }[] = [];
  const rest: Slot[] = [];
  for (const slot of slots) {
    const spots = slot.starter ? SPOTS[unit][slot.label] : undefined;
    const k = used.get(slot.label) ?? 0;
    if (spots && spots[k]) {
      used.set(slot.label, k + 1);
      const [depth, row] = spots[k];
      placed.push({ slot, col: left ? 3 - depth : depth + 1, row });
    } else rest.push(slot);
  }
  // Kickers and returners come from the special-teams spots, whichever unit is on.
  const special = (team.slots ?? []).filter((s) => ["K/P", "KR/PR"].includes(s.group) && !slots.includes(s));
  const openPlayer = open ? player(open.jersey) : null;
  return (
    <section className={cn("flex min-h-0 flex-col", left ? "pr-1" : "pl-1")} aria-label={`${team.school} ${team.mascot} ${unit}`}>
      <TeamBar team={team} right={`${unit === "offense" ? "Offense" : "Defense"}, ${team.record}`} />
      <div
        className={cn("grid min-h-0 flex-1 grid-rows-8 gap-1 py-1", left ? "grid-cols-[1fr_1fr_1.35fr] border-r-2 border-dashed border-edge pr-1" : "grid-cols-[1.35fr_1fr_1fr] pl-1")}
        aria-label={left ? "Line of scrimmage on the right" : undefined}
      >
        {placed.map(({ slot, col, row }) => (
          <Spot
            key={`${slot.label}-${row}`}
            team={team}
            player={player(slot.jersey)}
            label={slot.label}
            isOpen={openPlayer?.jersey === slot.jersey}
            style={{ gridColumn: col, gridRow: row }}
          />
        ))}
      </div>
      <ul
        className="flex h-[3.2rem] shrink-0 flex-wrap content-start gap-x-3 overflow-hidden border-t border-rule text-body leading-[1.6rem]"
        aria-label="Backups and specialists"
      >
        {[...special, ...rest].map((s, i) => (
          <li key={`${s.jersey}-${i}`} className="whitespace-nowrap">
            <span className="text-slate">{s.label}</span>{" "}
            <span className="font-medium tabular-nums" style={{ color: team.textColor }}>
              {s.jersey}
            </span>{" "}
            {player(s.jersey).last}
          </li>
        ))}
      </ul>
      <div className="h-[10rem] shrink-0 min-[1400px]:h-[11.5rem]">
        {openPlayer && open ? <OpenFace team={team} player={openPlayer} newest={open.newest} className="h-full" /> : <TeamNumbers team={team} />}
      </div>
    </section>
  );
}

/** A starter at their spot: the spot, the number and the LAST name, on one line. */
function Spot({ team, player, label, isOpen, style }: { team: BoardTeam; player: BoardPlayer; label: string; isOpen: boolean; style: CSSProperties }) {
  return (
    <button
      type="button"
      aria-label={`Open ${player.first} ${player.last}`}
      className={cn(
        "flex min-h-0 min-w-0 items-center gap-1.5 overflow-hidden border bg-surface pr-1 text-left hover:border-edge",
        isOpen ? "border-2" : "border-rule",
      )}
      style={{ ...style, ...(isOpen ? { background: team.tint, borderColor: team.color } : null) }}
    >
      <NumberBlock team={team} player={player} className="h-full min-w-[2.3rem] text-title" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-body leading-none font-medium" style={{ color: team.textColor }}>
          {label}
        </span>
        <LastName player={player} max={22} />
      </span>
    </button>
  );
}
