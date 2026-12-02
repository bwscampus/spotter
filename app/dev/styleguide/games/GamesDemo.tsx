"use client";

import { useSearchParams } from "next/navigation";
import { ButtonLink } from "@/components/ds/Button";
import { BottomBar, TopBar } from "@/components/ds/Chrome";
import { MotionRoot } from "@/components/ds/MotionRoot";
import { ProfileButton } from "@/components/ds/ProfileButton";
import { NavTabs } from "@/components/ds/Tabs";
import { ScheduledNote } from "@/components/game/ScheduledNote";
import { Placeholder } from "@/components/shell/Placeholder";
import { sampleTabs, sampleUser } from "../sample";

export function GamesDemo() {
  const scheduled = useSearchParams().get("scheduled");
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
      <MotionRoot>
        <ScheduledNote startsAt={scheduled} />
      </MotionRoot>
      <Placeholder title="Games" />
      <BottomBar />
    </div>
  );
}
