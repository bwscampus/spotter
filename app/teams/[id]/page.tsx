import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TabLinks } from "@/components/ds/Tabs";
import { AppPage } from "@/components/layout/Page";
import { GamesTab, ScheduleTab, StatsTab } from "@/components/teams/OtherTabs";
import { RosterTab } from "@/components/teams/RosterTab";
import { TeamActions } from "@/components/teams/TeamActions";
import { teamFill } from "@/lib/board/teamColor";
import { sportLabel } from "@/lib/rosters/types";
import { getSchedule } from "@/lib/server/repo/schedule";
import { pageUser } from "@/lib/server/pageUser";
import { getBoardChoices } from "@/lib/server/repo/account";
import { gamesForTeam, getTeamDetail } from "@/lib/server/repo/rosters";
import { scheduleFor } from "@/lib/schedule/types";
import { nameToUse } from "@/lib/setup/choices";
import { readTab, TEAM_TABS, type TeamTab } from "@/lib/teams/detail";
import { LocalDay } from "@/components/home/LocalDay";

export const metadata: Metadata = { title: "Team" };

// Typed by hand rather than with PageProps, which only exists once `next build`
// has generated route types, so `tsc` on a fresh clone would fail.
type TeamProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TAB_LABELS: Record<TeamTab, string> = {
  roster: "ROSTER",
  stats: "STATS",
  schedule: "SCHEDULE",
  games: "GAMES",
};

/**
 * One team (design: T-Detail): its roster with the pronunciations typed in
 * place, its season stats, its schedule and the games that use it. Another
 * account's team, or no team, is "not found". Each tab has its own address
 * (?tab=stats), so a reload or a link keeps it.
 */
export default async function Team({ params, searchParams }: TeamProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!UUID.test(id)) notFound();
  const user = await pageUser();
  const [detail, games, choices] = await Promise.all([
    getTeamDetail(user.id, id),
    gamesForTeam(user.id, id),
    getBoardChoices(user.id),
  ]);
  if (!detail) notFound();
  const tab = readTab(query.tab);
  const { team, players } = detail;
  const schedule =
    tab === "schedule"
      ? await getSchedule(user.id, id).then(
          (rows) => scheduleFor(rows, id),
          () => null,
        )
      : null;
  const sport = sportLabel(team.sport) ?? team.sport;
  const name = `${team.school} ${sport.toLowerCase()}`;
  const href = `/teams/${encodeURIComponent(id)}`;
  const uploadHref = `${href}/upload`;

  return (
    <AppPage
      active="teams"
      userName={
        nameToUse(choices.displayName, choices.accountName) ?? user.email
      }
    >
      <div className="border-b-2 border-sb-ink">
        {/* The team's own colour, with whichever ink reads on it. */}
        <div
          className="px-[clamp(16px,2.4vw,32px)] pt-1 pb-3"
          style={teamFill({
            side: "H",
            name: team.school,
            color: team.color ?? null,
          })}
        >
          <p className="m-0 font-sb-mono text-[13px] font-medium">
            <Link
              href="/teams"
              className="inline-flex min-h-11 items-center text-current underline"
            >
              Teams
            </Link>{" "}
            / {sport}
          </p>
          <h1 className="mt-1 mb-0 font-sb-cond text-[36px] leading-none font-bold">
            {team.school}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 bg-sb-paper-2 px-[clamp(16px,2.4vw,32px)] py-1.5">
          <TabLinks
            label="Team"
            tabs={TEAM_TABS.map((each) => ({
              href: each === "roster" ? href : `${href}?tab=${each}`,
              label: TAB_LABELS[each],
              current: each === tab,
            }))}
          />
          <span className="font-sb-mono text-[13px] font-semibold text-sb-ink-2">
            {players.length} {players.length === 1 ? "PLAYER" : "PLAYERS"} ·{" "}
            <span className="uppercase">
              UPDATED <LocalDay iso={team.updated_at} />
            </span>
          </span>
          <span className="flex-1" />
          <TeamActions
            id={id}
            name={name}
            players={players.length}
            games={games.length}
          />
        </div>
      </div>
      <div className="px-[clamp(16px,2.4vw,32px)] pt-5 pb-8">
        {tab === "roster" && <RosterTab teamId={id} players={players} />}
        {tab === "stats" && (
          <StatsTab
            sport={team.sport}
            players={players}
            uploadHref={uploadHref}
          />
        )}
        {tab === "schedule" && (
          <ScheduleTab games={schedule} uploadHref={uploadHref} />
        )}
        {tab === "games" && <GamesTab games={games} />}
      </div>
    </AppPage>
  );
}
