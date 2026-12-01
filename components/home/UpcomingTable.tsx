"use client";

import Link from "next/link";
import { draftHref } from "@/components/games/UpcomingGames";
import { draftTitle, gameDay, type Draft } from "@/lib/game/drafts";
import { prepTag, upcoming } from "@/lib/home/home";
import { sportLabel, type TeamSummary } from "@/lib/rosters/types";
import { useToday } from "@/lib/ui/useToday";
import { HomeBox, PrepTag, TD, TH } from "./parts";

/** At most this many rows on Home; the rest are on Games. */
const SHOWN = 5;

/** "Upcoming games" on a returning account's Home (design: A-Home): the games still to come, and what each needs. */
export function UpcomingTable({ drafts, teams }: { drafts: Draft[]; teams: TeamSummary[] }) {
  const today = useToday();
  const rows = today === null ? [] : upcoming(drafts, today).slice(0, SHOWN);
  return (
    <HomeBox title="UPCOMING GAMES" id="home-upcoming" link={{ href: "/games", label: "All games →" }} className="min-w-0 flex-[1.5_1_min(560px,100%)]">
      {today !== null && rows.length === 0 ? (
        <p className="m-0 px-4 py-5 text-[15px] text-sb-ink-2">
          No games coming up.{" "}
          <Link href="/games/new" className="font-semibold text-sb-ink underline">
            Set one up
          </Link>
          , or{" "}
          <Link href="/join" className="font-semibold text-sb-ink underline">
            join a partner&apos;s booth
          </Link>
          .
        </p>
      ) : (
        // relative: the screen-reader-only words in the table are placed against this box, so they scroll with it and never widen the page.
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-[15px]">
            <caption className="sr-only">Games still to come, soonest first</caption>
            <thead>
              <tr>
                <th scope="col" className={TH}>
                  DATE
                </th>
                <th scope="col" className={TH}>
                  MATCHUP
                </th>
                <th scope="col" className={TH}>
                  SPORT
                </th>
                <th scope="col" className={TH}>
                  PREP
                </th>
                <th scope="col" className={TH}>
                  <span className="sr-only">Open</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {today !== null &&
                rows.map((draft) => {
                  const tag = prepTag(draft, teams, today);
                  return (
                    <tr key={draft.id}>
                      <td className={`${TD} font-sb-mono whitespace-nowrap`}>{gameDay(draft.gameDate)}</td>
                      <td className={`${TD} font-semibold`}>{draftTitle(draft)}</td>
                      <td className={TD}>{sportLabel(draft.sport) ?? "-"}</td>
                      <td className={TD}>
                        <PrepTag tone={tag.tone} text={tag.text} />
                      </td>
                      <td className={`${TD} text-right`}>
                        <Link href={draftHref(draft)} className="inline-flex min-h-11 items-center text-sb-ink underline hover:text-sb-stamp">
                          Open<span className="sr-only"> {draftTitle(draft)}</span>
                        </Link>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}
    </HomeBox>
  );
}
