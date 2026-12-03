"use client";

import { useSearchParams } from "next/navigation";
import { ButtonLink } from "@/components/ds/Button";
import { BottomBar, TopBar } from "@/components/ds/Chrome";
import { ProfileButton } from "@/components/ds/ProfileButton";
import { NavTabs } from "@/components/ds/Tabs";
import { HomePage } from "@/components/home/HomePage";
import type { Activity, Entry } from "@/lib/activity";
import type { GameRow } from "@/lib/games";
import { sampleTabs, sampleUser } from "../sample";

// Home with made-up data: nothing is read or saved. Every name is made up.
// ?state=new is a brand-new account (checklist, no activity); ?state=none has
// activity but nothing scheduled; without it, a busy account.

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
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
    game("g1", 30, "Harbor Point Mariners", "Linden Grove Lions"),
    game("g2", 98, "St. Brendan Friars", "Harbor Point Mariners", true),
    game("g3", 170, "Harbor Point Mariners", "Northgate Ravens"),
  ];
}

function sampleActivity(now: number): Activity {
  const ago = (days: number, count?: number): Entry => ({ at: new Date(now - days * DAY).toISOString(), ...(count ? { count } : {}) });
  return {
    gamesCreated: [ago(80), ago(52), ago(40), ago(26), ago(19), ago(12), ago(6), ago(2)],
    gamesCalled: [ago(70), ago(45), ago(33), ago(21), ago(14), ago(5)],
    tilesShown: [ago(70, 48), ago(45, 61), ago(33, 52), ago(21, 70), ago(14, 66), ago(5, 74)],
    teamsCreated: [ago(90), ago(88), ago(60), ago(25)],
  };
}

const EMPTY: Activity = { gamesCreated: [], gamesCalled: [], tilesShown: [], teamsCreated: [] };

export function HomeSample({ now }: { now: number }) {
  const state = useSearchParams().get("state");
  const isNew = state === "new";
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
      <main className="mx-auto w-full max-w-[1040px] flex-1 px-gutter pt-block pb-section">
        <HomePage
          name="Dana Reyes"
          upcoming={isNew || state === "none" ? [] : sampleGames(now)}
          checklist={isNew ? { roster: true, game: false, micCheck: false, invite: false } : null}
          activity={isNew ? EMPTY : sampleActivity(now)}
          links={{ createTeam: "/dev/styleguide/teams?state=create", createGame: "/dev/styleguide/create-game", games: "/dev/styleguide/games" }}
          now={now}
        />
      </main>
      <BottomBar />
    </div>
  );
}
