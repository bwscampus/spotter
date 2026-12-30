import { Button } from "@/components/ds/Button";
import type { ReactNode } from "react";

/**
 * A stats sheet came where a roster was asked for (Jed, Dec 30: "offer to
 * build the roster from it and let the user confirm"): who it names, and
 * whether to start the team with them. Nothing is saved until they say so.
 */
export function StatsOffer({
  players,
  onUse,
  onOther,
  children,
}: {
  players: readonly string[];
  onUse: () => void;
  onOther: () => void;
  children?: ReactNode;
}) {
  return (
    <div role="group" aria-labelledby="stats-offer">
      <p id="stats-offer" className="text-title">
        This looks like a stats sheet, not a roster
      </p>
      <p className="mt-2 max-w-[38rem] text-slate">
        It names {players.length} players. You can start the team with them now and add the roster later for positions, classes and heights.
      </p>
      <ul aria-label="Players in the stats" className="mt-5 grid max-h-[18rem] grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-x-6 gap-y-1 overflow-y-auto">
        {players.map((player, i) => (
          <li key={`${player}-${i}`} className="tabular-nums">
            {player}
          </li>
        ))}
      </ul>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button onClick={onUse}>Use these players</Button>
        <Button variant="quiet" onClick={onOther}>
          Drop a different file
        </Button>
        {children}
      </div>
    </div>
  );
}
