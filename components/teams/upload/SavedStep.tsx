import { Button, ButtonLink } from "@/components/ds/Button";
import { teamFill } from "@/lib/board/teamColor";
import type { SavedCounts } from "@/lib/upload/review";

/**
 * Step 4 (design: T-Upload-Saved): the team in its colour, what was saved,
 * and where to go next. The files are gone by now: only the table was saved.
 */
export function SavedStep({
  school,
  sport,
  color,
  counts,
  files,
  scheduleSaved,
  teamHref,
  again,
  gameHref,
}: {
  school: string;
  sport: string;
  color: string | null;
  counts: SavedCounts;
  files: number;
  scheduleSaved: boolean;
  teamHref: string;
  /** "Add the other team": a link, or starting the steps over in place. */
  again: { href: string } | { onClick: () => void };
  /** Back to game setup, when the upload was opened from it. */
  gameHref: string | null;
}) {
  const facts: Array<[string, number]> = [
    ["PLAYERS", counts.players],
    ["WITH STATS", counts.withStats],
    ["PRONUNCIATIONS", counts.pronunciations],
    ["GAMES ON SCHEDULE", counts.games],
  ];
  const still =
    counts.missing === 0
      ? "Every player has a pronunciation."
      : `${counts.missing} ${counts.missing === 1 ? "player still needs" : "players still need"} a pronunciation. You can add them any time from the team page.`;
  const deleted = files === 0 ? "" : ` The ${files === 1 ? "file" : `${files} files`} you uploaded ${files === 1 ? "is" : "are"} deleted.`;

  return (
    <div className="flex flex-1 items-start justify-center px-[clamp(16px,2.4vw,32px)] py-14">
      <section role="status" aria-labelledby="saved-head" className="w-full max-w-[680px] border-2 border-sb-ink bg-white shadow-sb-hard">
        <div className="px-4 py-2.5 font-sb-cond text-base font-bold tracking-[.08em] uppercase" style={teamFill({ side: "H", name: school, color })}>
          {school} · {sport}
        </div>
        <div className="px-6 py-[22px]">
          <div className="flex items-center gap-3.5">
            <span aria-hidden="true" className="grid h-9 w-9 place-items-center bg-sb-ink text-white">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="square">
                <path d="M4 13l5 5L20 6" />
              </svg>
            </span>
            <h2 id="saved-head" className="m-0 font-sb-cond text-[32px] leading-none font-bold">
              Team saved.
            </h2>
          </div>
          <dl className="mt-[18px] mb-0 grid grid-cols-2 border border-sb-ink sm:grid-cols-4">
            {facts.map(([label, value], index) => (
              <div key={label} className={`px-3 py-2.5 ${index < facts.length - 1 ? "sm:border-r sm:border-sb-ink" : ""}`}>
                <dt className="font-sb-mono text-[11px] font-semibold">{label}</dt>
                <dd className="mt-1 mb-0 font-sb-cond text-[26px] font-bold">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3.5 mb-0 text-base leading-normal text-sb-ink-2">
            {still}
            {deleted}
          </p>
          {!scheduleSaved && (
            <p role="alert" className="mt-2.5 mb-0 text-base font-semibold text-sb-stamp">
              The schedule didn&apos;t save. Upload it again from the team page.
            </p>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            {"href" in again ? (
              <ButtonLink variant="primary" href={again.href} className="min-h-12">
                Add the other team
              </ButtonLink>
            ) : (
              <Button variant="primary" onClick={again.onClick} className="min-h-12">
                Add the other team
              </Button>
            )}
            {gameHref && <ButtonLink href={gameHref}>Back to game</ButtonLink>}
            <ButtonLink variant="text" href={teamHref}>
              View team
            </ButtonLink>
          </div>
        </div>
      </section>
    </div>
  );
}
