"use client";

import { useSearchParams } from "next/navigation";
import { ButtonLink } from "@/components/ds/Button";
import { BottomBar, TopBar } from "@/components/ds/Chrome";
import { ProfileButton } from "@/components/ds/ProfileButton";
import { NavTabs } from "@/components/ds/Tabs";
import { Recap } from "@/components/recap/Recap";
import { sampleTabs, sampleUser } from "../sample";
import { FIX_OPEN, fakeHeard, fakeRecap, type RecapState } from "./fakeRecap";

// The Post-Game Screen with a made-up game: nothing is read or saved.
// ?state= full (default), fix (Fix pronunciation open, with what the mic heard),
// fix-typed (open on a laptop that doesn't know what was heard), new (no score
// yet), empty (nothing heard or opened), old (a game from before recaps),
// roster-changed (one team's roster uploaded again since).

const STATES: readonly RecapState[] = ["full", "fix", "fix-typed", "new", "empty", "old", "roster-changed"];
const saves = () => new Promise<boolean>((done) => setTimeout(() => done(true), 400));

export function RecapDemo() {
  const asked = useSearchParams().get("state") as RecapState | null;
  const state = asked && STATES.includes(asked) ? asked : "full";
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
      <Recap
        key={state}
        view={fakeRecap(state)}
        heard={state === "fix-typed" ? {} : fakeHeard}
        links={{ next: "/dev/styleguide/create-game", print: "/dev/styleguide/print", invite: "/dev/styleguide/recap" }}
        onSaveScore={saves}
        onTeach={saves}
        onPronounce={saves}
        onHard={saves}
        openAtStart={state === "fix" || state === "fix-typed" ? FIX_OPEN : undefined}
      />
      <BottomBar />
    </div>
  );
}
