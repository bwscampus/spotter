import { TriangleAlert } from "lucide-react";
import { Tile } from "@/components/ds/Boxes";
import { playerFacts, type BoardPlayer } from "@/lib/firstBoard";
import { cn } from "@/lib/utils";

// =============================================================================
// The first board (onboarding screen 3; Jed, Dec 1: a grid of player tiles):
// one tile per player, the number large and light so the board reads at a
// glance, like a spotting board. Read-only. On the board's path, so it never
// animates (TECH_RULES 2, test/motionBoundary.test.ts).
// =============================================================================

export function BoardPreview({ players, className }: { players: BoardPlayer[]; className?: string }) {
  return (
    <ul aria-label="Players" className={cn("grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-4", className)}>
      {players.map((player, i) => (
        <li key={`${player.number ?? ""}-${player.last}-${i}`}>
          <Tile className={cn("flex h-full flex-col gap-1 p-5", player.flag && "border-warning")}>
            <p className="text-display font-light tabular-nums">{player.number ?? "–"}</p>
            <p className="text-title">
              {player.first} {player.last}
            </p>
            {playerFacts(player).length > 0 ? (
              <p className="flex flex-wrap gap-x-4 text-slate">
                {playerFacts(player).map((fact) => (
                  <span key={fact}>{fact}</span>
                ))}
              </p>
            ) : null}
            {player.statLine ? <p className="text-ink">{player.statLine}</p> : null}
            {player.flag ? (
              <p className="mt-auto flex items-start gap-2 pt-2 text-warning">
                <TriangleAlert aria-hidden="true" className="mt-1 size-5 shrink-0" />
                {player.flag}
              </p>
            ) : null}
          </Tile>
        </li>
      ))}
    </ul>
  );
}
