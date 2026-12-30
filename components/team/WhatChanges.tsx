import type { RosterChanges } from "@/lib/teamUpdate";

/** How many are named before "and 9 more". */
const NAMED = 6;

const listed = (all: readonly string[], join: string) =>
  all.length > NAMED + 1 ? `${all.slice(0, NAMED).join(join)}${join}and ${all.length - NAMED} more` : all.join(join);

/** What a roster would do to a team that has players, said while there's still a choice (lib/teamUpdate.ts works it out). */
export function WhatChanges({ changes, players }: { changes: RosterChanges; players: number }) {
  const { removed, changed, season } = changes;
  if (removed.length === 0 && changed.length === 0 && !season) return null;
  return (
    <div className="mt-3 flex max-w-[44rem] flex-col gap-2 text-slate">
      {season ? <p>This file is from {season}, not this team&rsquo;s season.</p> : null}
      {removed.length > 0 && removed.length >= players ? (
        <p>Nobody on this team is in it. A new roster takes everyone here off, so check that it&rsquo;s the right file.</p>
      ) : removed.length > 0 ? (
        <p>
          A new roster takes off {removed.length === 1 ? "1 player" : `${removed.length} players`} who {removed.length === 1 ? "isn\u2019t" : "aren\u2019t"} in
          it: {listed(removed, ", ")}.
        </p>
      ) : null}
      {changed.length > 0 ? (
        <div>
          <p>Either way, the file changes what&rsquo;s here for {changed.length === 1 ? "1 player" : `${changed.length} players`}:</p>
          <ul className="mt-1">
            {(changed.length > NAMED + 1 ? [...changed.slice(0, NAMED), `And ${changed.length - NAMED} more`] : changed).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
