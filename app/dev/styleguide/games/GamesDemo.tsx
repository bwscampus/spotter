"use client";

import { useSearchParams } from "next/navigation";
import { ButtonLink } from "@/components/ds/Button";
import { BottomBar, TopBar } from "@/components/ds/Chrome";
import { MotionRoot } from "@/components/ds/MotionRoot";
import { ProfileButton } from "@/components/ds/ProfileButton";
import { NavTabs } from "@/components/ds/Tabs";
import { ScheduledNote } from "@/components/game/ScheduledNote";
import { GamesList } from "@/components/games/GamesList";
import type { GameRow } from "@/lib/games";
import { sampleTabs, sampleUser } from "../sample";

// The Games tab with made-up games: nothing is read or saved. Every name is
// made up. ?state=empty shows it with no games; ?scheduled=<ISO time> shows
// the brief line Create Game's Schedule lands on.

const HOUR = 60 * 60 * 1000;
const t = (name: string) => ({ id: name, name });

function sampleGames(now: number): GameRow[] {
  const inHours = (hours: number) => new Date(Math.round((now + hours * HOUR) / (15 * 60 * 1000)) * 15 * 60 * 1000).toISOString();
  const game = (id: string, kind: GameRow["kind"], hours: number, home: string, away: string, extra: Partial<GameRow> = {}): GameRow => ({
    id,
    kind,
    startsAt: inHours(hours),
    gameDate: null,
    home: t(home),
    away: t(away),
    neutral: false,
    partner: false,
    reminders: true,
    finalScore: null,
    ...extra,
  });
  return [
    game("g0", "live", -1, "Harbor Point Mariners", "Seaview Gulls"),
    game("g7", "scheduled", 3, "Tolland Ridge Rockets", "Harbor Point Mariners"),
    game("g1", "scheduled", 30, "Harbor Point Mariners", "Linden Grove Lions"),
    game("g2", "scheduled", 98, "St. Brendan Friars", "Harbor Point Mariners", { neutral: true, partner: true }),
    game("g3", "scheduled", 170, "Harbor Point Mariners", "Northgate Ravens", { reminders: false }),
    game("g4", "scheduled", -30, "Coastline Prep Mariners", "Harbor Point Mariners"),
    game("g5", "completed", -150, "Harbor Point Mariners", "Mesa Grande Coyotes", { finalScore: "51-58", partner: true }),
    game("g6", "completed", -320, "Linden Grove Lions", "Harbor Point Mariners", { finalScore: "47-44" }),
  ];
}

export function GamesDemo({ now }: { now: number }) {
  const params = useSearchParams();
  const empty = params.get("state") === "empty";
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
        <ScheduledNote startsAt={params.get("scheduled")} />
      </MotionRoot>
      <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-block pb-block">
        <GamesList
          games={empty ? [] : sampleGames(now)}
          now={now}
          createHref="/dev/styleguide/create-game"
          links={{
            edit: () => "/dev/styleguide/create-game?state=schedule",
            testBoard: () => "/dev/styleguide/games",
            invite: () => "/dev/styleguide/games",
            print: () => "/dev/styleguide/print",
            start: () => "/dev/styleguide/prep-board",
            startAnyway: () => "/dev/styleguide/prep-board",
            resume: () => "/dev/styleguide/prep-board",
            recap: () => "/dev/styleguide/recap",
          }}
          onDelete={() => {}}
          onReminders={async () => true}
        />
      </main>
      <BottomBar />
    </div>
  );
}
