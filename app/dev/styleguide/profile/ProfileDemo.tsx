"use client";

import { useSearchParams } from "next/navigation";
import { ButtonLink } from "@/components/ds/Button";
import { BottomBar, TopBar } from "@/components/ds/Chrome";
import { NavTabs } from "@/components/ds/Tabs";
import { ProfileWindow, SECTIONS, type ProfileData, type Section } from "@/components/profile/ProfileWindow";
import type { Entry } from "@/lib/activity";
import { applyMode } from "@/lib/displayMode";
import { sampleTabs, sampleUser } from "../sample";

// The profile window with made-up data: nothing is saved, but Night booth
// really changes the page. Every name is made up.

const DAY = 24 * 60 * 60 * 1000;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function sample(now: number): ProfileData {
  const ago = (days: number, count?: number): Entry => ({ at: new Date(now - days * DAY).toISOString(), ...(count ? { count } : {}) });
  return {
    name: "Dana Reyes",
    email: "dana@example.com",
    sports: ["basketball", "football"],
    otherSports: [],
    roles: ["play_by_play"],
    mode: "light",
    reminderEmails: true,
    recapEmails: true,
    tipsEmails: true,
    freeForever: true,
    founding: false,
    teams: 4,
    games: 6,
    now,
    activity: {
      gamesCreated: [ago(80), ago(52), ago(40), ago(26), ago(19), ago(12), ago(6), ago(2)],
      gamesCalled: [ago(70), ago(45), ago(33), ago(21), ago(14), ago(5)],
      tilesShown: [ago(70, 48), ago(45, 61), ago(33, 52), ago(21, 70), ago(14, 66), ago(5, 74)],
      teamsCreated: [ago(90), ago(88), ago(60), ago(25)],
    },
  };
}

export function ProfileDemo({ now }: { now: number }) {
  const params = useSearchParams();
  const asked = params.get("section");
  const section = (SECTIONS as readonly string[]).includes(asked ?? "") ? (asked as Section) : "Profile";
  return (
    <div className="bg-booth flex min-h-screen flex-col">
      <TopBar
        tabs={<NavTabs items={sampleTabs} current="Home" label="Main" />}
        actions={
          <>
            <ButtonLink href="/dev/styleguide/create-game">Create game</ButtonLink>
            <ProfileWindow
              key={section}
              initials={sampleUser.initials}
              defaultOpen
              initialSection={section}
              data={params.get("state") === "loading" ? null : sample(now)}
              actions={{
                saveAboutYou: async () => {
                  await wait(300);
                  return true;
                },
                setMode: async (mode) => {
                  applyMode(mode);
                  await wait(300);
                  return true;
                },
                setEmails: async () => {
                  await wait(300);
                  return true;
                },
                signOut: () => {},
                deleteAccount: async () => {
                  await wait(600);
                  return false;
                },
              }}
            />
          </>
        }
      />
      <main className="mx-auto w-full max-w-[1040px] flex-1 px-gutter pt-block pb-block">
        <h1 className="text-hero font-light">Home</h1>
      </main>
      <BottomBar />
    </div>
  );
}
