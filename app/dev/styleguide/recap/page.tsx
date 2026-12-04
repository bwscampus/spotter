import type { Metadata } from "next";
import { ButtonLink } from "@/components/ds/Button";
import { BottomBar, TopBar } from "@/components/ds/Chrome";
import { ProfileButton } from "@/components/ds/ProfileButton";
import { NavTabs } from "@/components/ds/Tabs";
import { sampleTabs, sampleUser } from "../sample";

export const metadata: Metadata = { title: "Sample post-game page: StatCast styleguide" };

// Where End game goes until the recap is built (Jed, Dec 3): the matchup, the
// recap to come, and one big button to set up the next game (SPEC, Post-Game
// Screen). Made-up teams.
export default function SampleRecapPage() {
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
      <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-block pb-block">
        <h1 className="text-hero font-light text-balance">Game over</h1>
        <p className="mt-2 text-lead">Kettle Creek Comets at Ashford Glen Falcons</p>
        <p className="mt-4 text-lead text-slate">Your recap is coming soon.</p>
        <ButtonLink href="/dev/styleguide/create-game" className="mt-block min-h-16 px-10 text-lead">
          Set up your next game
        </ButtonLink>
      </main>
      <BottomBar />
    </div>
  );
}
