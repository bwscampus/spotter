import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { MotionRoot } from "@/components/ds/MotionRoot";
import { ScheduledFromQuery } from "@/components/game/ScheduledNote";
import { Games } from "@/components/games/Games";
import { getViewer } from "@/lib/server/auth";
import { mayUseLiveStats } from "@/lib/server/liveStats";
import { accountSettings } from "@/lib/server/repo/account";
import { listGames } from "@/lib/server/repo/games";
import { drawnAt } from "@/lib/teams";

export const metadata: Metadata = { title: "Games" };

async function GamesForViewer() {
  await connection();
  const viewer = await getViewer();
  // proxy.ts sends a signed-out visitor to sign-in first, so this is only a backstop.
  if (!viewer.user) return null;
  const [games, settings] = await Promise.all([listGames(viewer.user.id), accountSettings(viewer.user.id)]);
  return <Games games={games} now={drawnAt()} remindersOff={settings?.reminderEmails === false} liveStats={mayUseLiveStats(viewer.user)} />;
}

/** The Games tab (SPEC, Home Screen "Games" and "Scheduled Games"; Jed, Dec 2), and the brief "Scheduled for …" line after Create Game's Schedule. */
export default function GamesPage() {
  return (
    <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-block pb-block">
      <Suspense fallback={null}>
        <MotionRoot>
          <ScheduledFromQuery />
        </MotionRoot>
      </Suspense>
      <Suspense fallback={<h1 className="text-hero font-light">Games</h1>}>
        <GamesForViewer />
      </Suspense>
    </main>
  );
}
