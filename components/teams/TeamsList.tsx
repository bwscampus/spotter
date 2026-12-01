"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Button, ButtonLink } from "@/components/ds/Button";
import { EmptyState } from "@/components/ds/EmptyState";
import { Tag } from "@/components/ds/Tag";
import { LocalDay } from "@/components/home/LocalDay";
import { TeamSwatch } from "@/components/home/parts";
import { OFFERED_SPORTS, SPORT_LABELS, sportLabel, type TeamSummary } from "@/lib/rosters/types";
import { filterTeams, needsALook, usedIn } from "@/lib/teams/detail";

const TH = "sticky top-0 border-b-2 border-sb-ink bg-white px-3 py-2 text-left font-sb-mono text-xs font-semibold whitespace-nowrap";
const TD = "h-12 border-b border-sb-rule px-3 align-middle";

/**
 * Every team (one school in one sport) and where each stands (design: T-List).
 * Search and the sport filter work as you type, in the browser: the list is
 * this account's own, already on the page.
 */
export function TeamsList({ teams, games }: { teams: TeamSummary[]; /** Games using each team, by its id. */ games: Record<string, number> }) {
  const [search, setSearch] = useState("");
  const [sport, setSport] = useState("");
  const searchId = useId();
  const sportId = useId();
  const shown = filterTeams(teams, search, sport);
  // Only the sports this account has teams in, the offered ones first.
  const sports = [...new Set(teams.map((team) => team.sport))].sort(
    (a, b) => (OFFERED_SPORTS as readonly string[]).indexOf(a) - (OFFERED_SPORTS as readonly string[]).indexOf(b),
  );

  if (teams.length === 0) {
    return (
      <EmptyState
        glyph="+"
        title="No teams yet"
        action={
          <div className="flex flex-col items-start gap-2">
            <ButtonLink variant="primary" href="/teams/new">
              Add team
            </ButtonLink>
            <span className="text-sm text-sb-ink-3">Files are read, then deleted. We never store them.</span>
          </div>
        }
      >
        Upload a roster to add your first team. A PDF, a phone photo, a spreadsheet or pasted text all work.
      </EmptyState>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <label htmlFor={searchId} className="mb-1.5 block text-sm font-semibold">
            Search
          </label>
          <input
            id={searchId}
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="School name"
            className="block h-11 w-[280px] max-w-full border-2 border-sb-ink bg-white px-2.5 text-base text-sb-ink"
          />
        </div>
        <div>
          <label htmlFor={sportId} className="mb-1.5 block text-sm font-semibold">
            Sport
          </label>
          <select id={sportId} value={sport} onChange={(event) => setSport(event.target.value)} className="block h-11 border-2 border-sb-ink bg-white px-2.5 text-base text-sb-ink">
            <option value="">All sports</option>
            {sports.map((each) => (
              <option key={each} value={each}>
                {SPORT_LABELS[each as keyof typeof SPORT_LABELS] ?? each}
              </option>
            ))}
          </select>
        </div>
        <p className="m-0 ml-auto max-w-[420px] text-sm text-sb-ink-3">
          A team is one school in one sport. Valley Ridge football and Valley Ridge basketball are two teams.
        </p>
      </div>

      {shown.length === 0 ? (
        <div role="status" className="border-2 border-sb-ink bg-white px-5 py-8 text-center">
          <div className="font-sb-cond text-xl font-bold">No teams match &quot;{search.trim() || SPORT_LABELS[sport as keyof typeof SPORT_LABELS]}&quot;</div>
          <p className="mt-1.5 mb-0 text-[15px] text-sb-ink-2">Check the spelling, or add it as a new team.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <Button
              onClick={() => {
                setSearch("");
                setSport("");
              }}
            >
              Clear search
            </Button>
            <ButtonLink variant="primary" href="/teams/new">
              Add team
            </ButtonLink>
          </div>
        </div>
      ) : (
        <div className="relative overflow-x-auto border-2 border-sb-ink bg-white">
          <table className="w-full min-w-[860px] border-collapse text-[15px]">
            <caption className="sr-only">Your teams</caption>
            <thead>
              <tr>
                {["TEAM", "SPORT", "PLAYERS", "LAST UPDATED", "USED IN", "NEEDS A LOOK"].map((head) => (
                  <th key={head} scope="col" className={`${TH} ${head === "PLAYERS" ? "text-right" : ""}`}>
                    {head}
                  </th>
                ))}
                <th scope="col" className={TH}>
                  <span className="sr-only">Update</span>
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
                  <td className={TD}>{sportLabel(team.sport) ?? team.sport}</td>
                  <td className={`${TD} text-right font-sb-mono`}>{team.playerCount}</td>
                  <td className={`${TD} font-sb-mono`}>
                    <LocalDay iso={team.updated_at} />
                  </td>
                  <td className={TD}>{usedIn(games[team.id] ?? 0)}</td>
                  <td className={TD}>
                    <span className="flex flex-wrap gap-1.5">
                      {needsALook(team).map((look) => (
                        <Tag key={look.text} tone={look.tone}>
                          {look.text.toUpperCase()}
                        </Tag>
                      ))}
                    </span>
                  </td>
                  <td className={`${TD} text-right`}>
                    <Link href={`/teams/${encodeURIComponent(team.id)}/upload`} className="inline-flex min-h-11 items-center text-sb-ink underline hover:text-sb-stamp">
                      Update<span className="sr-only"> {team.school}</span>
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
