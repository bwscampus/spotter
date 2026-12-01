import Link from "next/link";
import { buttonClass } from "@/components/ds/Button";
import type { PastGame } from "@/lib/game/pastGames";
import { sportLabel, type TeamSummary } from "@/lib/rosters/types";
import { LocalDay } from "./LocalDay";
import { HomeBox, TD, TH, TeamSwatch } from "./parts";

/** At most this many teams on Home; the rest are on Teams. */
const SHOWN = 6;

/** "Your teams" on a returning account's Home (design: A-Home). */
export function TeamsTable({ teams }: { teams: TeamSummary[] }) {
  const shown = [...teams].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, SHOWN);
  return (
    <HomeBox title="YOUR TEAMS" id="home-teams" link={{ href: "/teams", label: "All teams →" }}>
      {shown.length === 0 ? (
        <p className="m-0 px-4 py-5 text-[15px] text-sb-ink-2">
          No teams yet.{" "}
          <Link href="/teams/new" className="font-semibold text-sb-ink underline">
            Add a team
          </Link>
        </p>
      ) : (
        <table className="w-full border-collapse text-[15px]">
          <caption className="sr-only">Your teams, most recently updated first</caption>
          <thead>
            <tr>
              <th scope="col" className={TH}>
                TEAM
              </th>
              <th scope="col" className={TH}>
                SPORT
              </th>
              <th scope="col" className={TH}>
                UPDATED
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((team) => (
              <tr key={team.id}>
                <td className={`${TD} font-semibold`}>
                  <Link href={`/teams/${encodeURIComponent(team.id)}`} className="inline-flex min-h-11 items-center text-sb-ink no-underline hover:underline">
                    <TeamSwatch color={team.color} />
                    {team.school}
                  </Link>
                </td>
                <td className={TD}>{sportLabel(team.sport) ?? "-"}</td>
                <td className={`${TD} font-sb-mono`}>
                  <LocalDay iso={team.updated_at} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </HomeBox>
  );
}

/** "Last game" (design: A-Home): the most recent game called, and its rating. No score: none is kept yet. */
export function LastGame({ game }: { game: PastGame | null }) {
  if (!game) return null;
  return (
    <HomeBox title="LAST GAME" id="home-last">
      <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5">
        <div>
          <div className="text-base font-semibold">
            {game.awaySchool} at {game.homeSchool}
          </div>
          <div className="font-sb-mono text-sm text-sb-ink-3">
            <LocalDay iso={game.startedAt} />
            {[sportLabel(game.sport), game.rating === null ? "Not rated" : `Rated ${game.rating} of 5`].filter(Boolean).map((part) => ` · ${part}`)}
          </div>
        </div>
        <Link href="/games" className={buttonClass("outline")}>
          Past games
        </Link>
      </div>
    </HomeBox>
  );
}
