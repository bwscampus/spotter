"use client";

import { useSearchParams } from "next/navigation";
import { ButtonLink } from "@/components/ds/Button";
import { BottomBar, TopBar } from "@/components/ds/Chrome";
import { ProfileButton } from "@/components/ds/ProfileButton";
import { NavTabs } from "@/components/ds/Tabs";
import { HomePage } from "@/components/home/HomePage";
import type { GameRow } from "@/lib/games";
import { sampleTabs, sampleUser } from "../sample";

// Home with made-up data: nothing is read or saved. Every name is made up.
// ?state=new is a brand-new account (the checklist); ?state=none has nothing
// scheduled; without it, a busy account with a live game and one that's late.

const HOUR = 60 * 60 * 1000;
const t = (name: string) => ({ id: name, name });

function sampleGames(now: number): GameRow[] {
  const at = (hours: number) => new Date(Math.round((now + hours * HOUR) / (15 * 60 * 1000)) * 15 * 60 * 1000).toISOString();
  const game = (id: string, hours: number, home: string, away: string, neutral = false): GameRow => ({
    id,
    kind: "scheduled",
    startsAt: at(hours),
    gameDate: null,
    home: t(home),
    away: t(away),
    neutral,
    partner: false,
    reminders: true,
    finalScore: null,
  });
  return [
    game("g0", -0.25, "Harbor Point Mariners", "Seaview Gulls"),
    game("g1", 30, "Harbor Point Mariners", "Linden Grove Lions"),
    game("g2", 98, "St. Brendan Friars", "Harbor Point Mariners", true),
    game("g3", 170, "Harbor Point Mariners", "Northgate Ravens"),
  ];
}

export function HomeSample({ now }: { now: number }) {
  const state = useSearchParams().get("state");
  const isNew = state === "new";
  const upcoming = isNew || state === "none" ? [] : sampleGames(now);
  const live = upcoming.slice(1, 2).map((game) => ({ ...game, id: "live", kind: "live" as const, home: t("Tolland Ridge Rockets") }));
  return (
    <div className="bg-booth flex min-h-screen flex-col">
      <TopBar
        tabs={<NavTabs items={sampleTabs} current="Home" label="Main" />}
        actions={
          <>
            <ButtonLink href="/dev/styleguide/create-game">Create game</ButtonLink>
            <ProfileButton initials={sampleUser.initials} />
          </>
        }
      />
      <main className="mx-auto w-full max-w-[1040px] flex-1 px-gutter pt-block pb-block">
        <HomePage
          name="Dana Reyes"
          live={live}
          upcoming={upcoming}
          checklist={isNew ? { roster: false, game: false, invite: false } : null}
          links={{
            addTeam: "/dev/styleguide/teams?state=create",
            createGame: "/dev/styleguide/create-game",
            games: "/dev/styleguide/games",
            sendToLaptop: "/dev/styleguide/continue",
          }}
          now={now}
        />
      </main>
      <BottomBar />
    </div>
  );
}
