import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppPage } from "@/components/layout/Page";
import { UploadFlow } from "@/components/teams/upload/UploadFlow";
import { readSetupReturn, type SearchParams } from "@/lib/game/setupReturn";
import { loadRosterState, TEAM_LOAD_ERROR } from "@/lib/rosters/loadRosters";
import { pageUser } from "@/lib/server/pageUser";
import { getBoardChoices } from "@/lib/server/repo/account";
import { getSchedule } from "@/lib/server/repo/schedule";
import { nameToUse } from "@/lib/setup/choices";

export const metadata: Metadata = { title: "Upload new files" };

// Typed by hand rather than with PageProps, which only exists once `next build`
// has generated route types, so `tsc` on a fresh clone would fail.
type TeamProps = { params: Promise<{ id: string }>; searchParams: Promise<SearchParams> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Upload new files for a saved team (design: T-Upload): the same four steps,
 * starting from the saved players, so a stats sheet or a schedule alone can
 * be added, and a new roster keeps every pronunciation it can.
 */
export default async function TeamUpload({ params, searchParams }: TeamProps) {
  const [{ id }, back] = await Promise.all([params, searchParams.then(readSetupReturn)]);
  // A malformed id would reach Postgres as a cast error; it is simply not a team.
  if (!UUID.test(id)) notFound();
  const user = await pageUser();
  const [load, choices, games] = await Promise.all([
    loadRosterState(id),
    getBoardChoices(user.id).catch(() => null),
    getSchedule(user.id, id).then((rows) => rows.length, () => null),
  ]);
  if (load.status === "missing") notFound();
  const userName = (choices && nameToUse(choices.displayName, choices.accountName)) ?? user.email;

  return (
    <AppPage active="teams" userName={userName}>
      {load.status === "error" ? (
        // Never an empty table: Save would replace the saved players with none.
        <p role="alert" className="m-[clamp(16px,2.4vw,32px)] border-2 border-sb-stamp bg-sb-stamp-fill px-3.5 py-3 text-[15px] font-semibold">
          {TEAM_LOAD_ERROR}
        </p>
      ) : (
        <UploadFlow key={load.roster.id} rosterId={load.roster.id} team={load.roster.team} players={load.roster.players} savedGames={games} back={back} />
      )}
    </AppPage>
  );
}
