import type { Metadata } from "next";
import { ButtonLink } from "@/components/ds/Button";
import { PageToolbar } from "@/components/ds/Toolbar";
import { AppPage } from "@/components/layout/Page";
import { TeamsList } from "@/components/teams/TeamsList";
import { pageUser } from "@/lib/server/pageUser";
import { getBoardChoices } from "@/lib/server/repo/account";
import { gamesPerTeam, listRosters } from "@/lib/server/repo/rosters";
import { nameToUse } from "@/lib/setup/choices";

export const metadata: Metadata = { title: "Teams" };

/** /teams (design: T-List): this account's teams and where each stands. A failed read says so, never "No teams yet". */
export default async function Teams() {
  const user = await pageUser();
  const choices = await getBoardChoices(user.id);
  const read = await Promise.all([listRosters(user.id), gamesPerTeam(user.id)]).then(
    ([teams, games]) => ({ ok: true as const, teams, games }),
    () => ({ ok: false as const }),
  );

  return (
    <AppPage
      active="teams"
      userName={nameToUse(choices.displayName, choices.accountName) ?? user.email}
      toolbar={
        <PageToolbar title="Teams">
          <ButtonLink variant="primary" href="/teams/new">
            Add team
          </ButtonLink>
        </PageToolbar>
      }
    >
      <div className="px-[clamp(16px,2.4vw,32px)] pt-6 pb-8">
        {read.ok ? (
          <TeamsList teams={read.teams} games={read.games} />
        ) : (
          <p role="alert" className="m-0 border-2 border-sb-stamp bg-sb-stamp-fill px-3.5 py-3 text-[15px] font-semibold">
            Couldn&apos;t load your teams. Reload to try again.
          </p>
        )}
      </div>
    </AppPage>
  );
}
