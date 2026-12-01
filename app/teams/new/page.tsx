import type { Metadata } from "next";
import { AppPage } from "@/components/layout/Page";
import { UploadFlow } from "@/components/teams/upload/UploadFlow";
import { readSetupReturn, type SearchParams } from "@/lib/game/setupReturn";
import { EMPTY_TEAM } from "@/lib/rosters/editor";
import { startingSport } from "@/lib/rosters/sportOptions";
import { pageUser } from "@/lib/server/pageUser";
import { getAbout, getBoardChoices } from "@/lib/server/repo/account";
import { nameToUse } from "@/lib/setup/choices";

export const metadata: Metadata = { title: "Add a team" };

type NewTeamProps = { searchParams: Promise<SearchParams> };

/**
 * Add a team (design: T-Upload): drop the files, read them, review, save.
 * Reached from game setup's "Add a team" (`?for=game&side=…`), Saved offers
 * the way back to the game. The announcer's first sport starts picked.
 */
export default async function NewTeam({ searchParams }: NewTeamProps) {
  const user = await pageUser();
  const [back, about, choices] = await Promise.all([
    searchParams.then(readSetupReturn),
    getAbout(user.id).catch(() => null),
    getBoardChoices(user.id).catch(() => null),
  ]);

  return (
    <AppPage active="teams" userName={(choices && nameToUse(choices.displayName, choices.accountName)) ?? user.email}>
      {/* Keyed by the way back, so "Add the other team" from game setup starts a fresh upload. */}
      <UploadFlow key={JSON.stringify(back)} rosterId={null} team={{ ...EMPTY_TEAM, sport: startingSport(about?.sports ?? []) }} players={[]} savedGames={null} back={back} />
    </AppPage>
  );
}
