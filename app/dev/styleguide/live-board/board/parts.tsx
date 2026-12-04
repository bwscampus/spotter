import { cn } from "@/lib/utils";
import { type BoardPlayer, type BoardTeam, nameSize } from "./mockBoard";

// Pieces the three layouts share: the big last name sized to its box, the
// stat cells, the open tile's close button and the "newest" mark.

/** The LAST name as big as its box allows (container units), never under 18px. */
export function LastName({ player, max, className }: { player: BoardPlayer; max: number; className?: string }) {
  return (
    <span className={cn("block [container-type:inline-size]", className)}>
      <span className="block truncate leading-[1.05] font-medium tracking-[-0.01em] uppercase" style={{ fontSize: nameSize(player.last, max) }}>
        {player.last}
      </span>
    </span>
  );
}

/** How to say it, when the name is hard: the last-name part if the whole is long. */
export function sayIt(player: BoardPlayer, room = 16): string | null {
  const r = player.respelling;
  if (!r) return null;
  if (r.length <= room) return r;
  const parts = r.split(" ");
  return parts[parts.length - 1];
}

/** Stat cells: the value big enough to read, the label quieter beside it. */
export function StatCells({ stats, className }: { stats: { label: string; value: string }[]; className?: string }) {
  return (
    <dl className={cn("flex flex-wrap gap-x-3 text-body leading-tight", className)}>
      {stats.map((s) => (
        <div key={s.label} className="flex items-baseline gap-1">
          <dd className="font-medium tabular-nums">{s.value}</dd>
          <dt className="text-slate">{s.label}</dt>
        </div>
      ))}
    </dl>
  );
}

export function CloseTile({ player }: { player: BoardPlayer }) {
  return (
    <button
      type="button"
      aria-label={`Close ${player.first} ${player.last}`}
      className="grid size-10 shrink-0 place-items-center rounded-pill border border-edge bg-surface text-title leading-none text-ink hover:bg-page"
    >
      ×
    </button>
  );
}

/** The newest open tile, the one Esc closes. */
export function NewestTag({ team }: { team: BoardTeam }) {
  return (
    <span className="shrink-0 px-2 text-body font-medium whitespace-nowrap" style={{ background: team.color, color: team.onColor }}>
      Newest: Esc closes
    </span>
  );
}

/** Position, grade, height and weight on one line. */
export function Bio({ player, className }: { player: BoardPlayer; className?: string }) {
  return (
    <span className={cn("text-body whitespace-nowrap text-slate", className)}>
      {player.position} {player.grade} {player.height} {player.weight}
    </span>
  );
}
