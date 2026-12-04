"use client";

import { opensFirst, type NameGroup, type NamePlayer } from "@/lib/sameNames";
import { cn } from "@/lib/utils";

// =============================================================================
// Create Game's "Same or similar names" (SPEC, Create Game; Jed, Dec 2). Calm:
// one row per group with a thin line between, nothing at all when there are
// none. Better stats first. Everyone who opens on the last name alone is
// marked: the whole group until there's a pick (Jed, Dec 3), and a click
// makes one player the only one. When every player in a group is called a
// lot, they all open and there's nothing to pick.
// =============================================================================

/** The group's last names as said: "Smith", or "Fennimore or Fenimore". */
function sharedName(group: NameGroup): string {
  const names = [...new Set(group.players.map((player) => player.last))];
  return names.join(" or ");
}

export function SameNames({
  groups,
  picks,
  teamOf,
  onPick,
}: {
  groups: readonly NameGroup[];
  /** The announcer's pick per group key. */
  picks: Readonly<Record<string, string>>;
  /** "Mariners": the short name of a player's team. */
  teamOf: (player: NamePlayer) => string;
  onPick: (groupKey: string, playerId: string) => void;
}) {
  if (groups.length === 0) return null;
  return (
    <section aria-labelledby="same-names" className="mt-section max-w-[64rem]">
      <h2 id="same-names" className="text-title font-light">
        Same or similar names
      </h2>
      <p className="mt-2 text-slate">Said alone, a last name opens the player marked. Say the first name too for anyone else.</p>
      <ul className="mt-6 border-t border-rule">
        {groups.map((group) => {
          const pick = picks[group.key];
          const opens = new Set(opensFirst(group, pick));
          const picked = opens.size === 1;
          const name = sharedName(group);
          return (
            <li key={group.key} className="grid grid-cols-[12rem_1fr] gap-x-8 border-b border-rule py-4">
              <p className="pt-3 text-ink">{name}</p>
              <div role={group.allOpen ? undefined : "radiogroup"} aria-label={group.allOpen ? undefined : `Who opens on “${name}”`}>
                {group.players.map((player) => {
                  const marked = opens.has(player.id);
                  const row = (
                    <>
                      <span className="w-12 shrink-0 text-slate tabular-nums">{player.jersey ? `#${player.jersey}` : ""}</span>
                      <span className="min-w-0 flex-1">
                        <span className="text-ink">{[player.first, player.last].filter(Boolean).join(" ")}</span>
                        <span className="ml-3 text-slate">{teamOf(player)}</span>
                        {player.statLine ? <span className="block truncate text-slate">{player.statLine}</span> : null}
                      </span>
                      <span
                        className={cn(
                          "shrink-0 text-right",
                          marked ? "text-azure" : "text-slate opacity-0 group-hover/pick:opacity-100 group-focus-visible/pick:opacity-100",
                        )}
                      >
                        {marked ? (
                          <span className="inline-flex items-center gap-2">
                            <span aria-hidden="true" className="size-2.5 rounded-full bg-azure" />
                            Opens
                          </span>
                        ) : group.allOpen ? null : (
                          "Open only this one"
                        )}
                      </span>
                    </>
                  );
                  return group.allOpen ? (
                    <div key={player.id} className="flex min-h-12 items-start gap-4 py-2">
                      {row}
                    </div>
                  ) : (
                    <button
                      key={player.id}
                      type="button"
                      role="radio"
                      aria-checked={picked && marked}
                      onClick={() => onPick(group.key, player.id)}
                      className="group/pick flex min-h-12 items-start gap-4 -mx-3 w-[calc(100%+1.5rem)] rounded-tile px-3 py-2 text-left transition-[background-color] hover:bg-ink/[0.04] focus-visible:outline-2 focus-visible:outline-azure"
                    >
                      {row}
                    </button>
                  );
                })}
                {group.allOpen ? (
                  <p className="mt-1 text-slate">{group.players.length === 2 ? "Both play a lot, so both open." : "They all play a lot, so they all open."}</p>
                ) : !picked ? (
                  <p className="mt-1 text-slate">{group.players.length === 2 ? "Both open until you pick one." : "They all open until you pick one."}</p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
