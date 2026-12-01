import type { Metadata } from "next";
import { Checklist } from "@/components/home/Checklist";
import { NewUserAside } from "@/components/home/NewUserAside";
import { NextGameCard } from "@/components/home/NextGameCard";
import { OpenGameStrip } from "@/components/home/OpenGameStrip";
import { LastGame, TeamsTable } from "@/components/home/TeamsAndLastGame";
import { UpcomingTable } from "@/components/home/UpcomingTable";
import { AppPage } from "@/components/layout/Page";
import { draftHref } from "@/components/games/UpcomingGames";
import { checklist } from "@/lib/home/home";
import { pageUser } from "@/lib/server/pageUser";
import { getBoardChoices } from "@/lib/server/repo/account";
import { listDrafts, listPastGames } from "@/lib/server/repo/games";
import { listRosters } from "@/lib/server/repo/rosters";
import { nameToUse } from "@/lib/setup/choices";

export const metadata: Metadata = { title: "Home" };

/**
 * Home, the signed-in start page (design: A-Home; "/" is the public site).
 *
 * Until the first real game is called it is a checklist (docs/SPEC.md section
 * 3), with what game night needs beside it. After that it is the next game and
 * what is left to do for it, the games to come, the teams and the last game.
 * Everything on it is this account's own, read by its session.
 */
export default async function Home() {
  const user = await pageUser();
  const [past, drafts, teams, choices] = await Promise.all([listPastGames(user.id), listDrafts(user.id), listRosters(user.id), getBoardChoices(user.id)]);
  const games = past.ok ? past.games : [];
  const upcoming = drafts.ok ? drafts.drafts : [];
  const name = nameToUse(choices.displayName, choices.accountName);
  // A failed read of past games is not "no games": show the returning view, which says what it couldn't load.
  const newUser = past.ok && games.length === 0;

  return (
    <AppPage active="home" userName={name ?? user.email}>
      <div className="box-border flex flex-col gap-[22px] px-[clamp(16px,2.4vw,32px)] pt-6 pb-8">
        <OpenGameStrip />
        {!drafts.ok && (
          <p role="alert" className="m-0 border-2 border-sb-stamp bg-sb-stamp-fill px-3.5 py-3 text-[15px] font-semibold">
            Couldn&apos;t load your upcoming games. Reload to try again.
          </p>
        )}
        {newUser ? (
          <div className="flex flex-wrap items-start gap-8">
            <Checklist
              name={name}
              items={checklist({
                onboarded: user.onboarded !== false,
                teams,
                drafts: upcoming,
                nextDraftHref: upcoming[0] ? draftHref(upcoming[0]) : null,
                draftsLoaded: drafts.ok,
              })}
            />
            <NewUserAside upcomingCount={upcoming.length} />
          </div>
        ) : (
          <>
            <NextGameCard drafts={upcoming} teams={teams} canListen={user.emailVerified} choices={choices} />
            <div className="flex flex-wrap items-start gap-[22px]">
              <UpcomingTable drafts={upcoming} teams={teams} />
              <div className="flex min-w-0 flex-[1_1_min(380px,100%)] flex-col gap-[22px]">
                <TeamsTable teams={teams} />
                {past.ok ? (
                  <LastGame game={games[0] ?? null} />
                ) : (
                  <p role="alert" className="m-0 border-2 border-sb-stamp bg-sb-stamp-fill px-3.5 py-3 text-[15px] font-semibold">
                    Couldn&apos;t load your past games. Reload to try again.
                  </p>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </AppPage>
  );
}
