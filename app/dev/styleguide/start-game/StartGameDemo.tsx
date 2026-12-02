"use client";

import { useSearchParams } from "next/navigation";
import { ButtonLink } from "@/components/ds/Button";
import { BottomBar, TopBar } from "@/components/ds/Chrome";
import { ProfileButton } from "@/components/ds/ProfileButton";
import { NavTabs } from "@/components/ds/Tabs";
import { StartPlaceholder } from "@/components/game/StartPlaceholder";
import { teamName } from "@/lib/createGame";
import { SAMPLE_TEAMS } from "../create-game/CreateGameDemo";
import { sampleTabs, sampleUser } from "../sample";

export function StartGameDemo() {
  const params = useSearchParams();
  const find = (id: string | null) => SAMPLE_TEAMS.find((team) => team.id === id) ?? SAMPLE_TEAMS[0];
  return (
    <div className="bg-booth flex min-h-screen flex-col">
      <TopBar
        tabs={<NavTabs items={sampleTabs} current="Games" label="Main" />}
        actions={
          <>
            <ButtonLink href="/dev/styleguide/create-game">Create game</ButtonLink>
            <ProfileButton initials={sampleUser.initials} />
          </>
        }
      />
      <StartPlaceholder
        home={teamName(find(params.get("home")))}
        away={teamName(find(params.get("away") ?? "lions"))}
        neutral={params.get("neutral") === "1"}
      />
      <BottomBar />
    </div>
  );
}
