"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { ButtonLink } from "@/components/ds/Button";
import { BottomBar, TopBar } from "@/components/ds/Chrome";
import { MotionRoot } from "@/components/ds/MotionRoot";
import { ProfileButton } from "@/components/ds/ProfileButton";
import { NavTabs } from "@/components/ds/Tabs";
import { CreateGame, type TeamPlayer } from "@/components/game/CreateGame";
import type { GameTeam } from "@/lib/createGame";
import { sampleTabs, sampleUser } from "../sample";

// Create Game with made-up teams and players: nothing is read or saved. Every
// name is made up. ?state= picked | schedule | neutral | sports | none opens on
// that view; without it the page starts empty.

const team = (id: string, school: string, mascot: string, sport: string, color: string): GameTeam => ({ id, school, mascot, sport, season: "2026-27", color });

export const SAMPLE_TEAMS: GameTeam[] = [
  team("mariners", "Harbor Point", "Mariners", "basketball", "#1d4e89"),
  team("lions", "Linden Grove", "Lions", "basketball", "#8b1e2d"),
  team("friars", "St. Brendan", "Friars", "basketball", "#2f6b3a"),
  team("lakers", "Lakeview", "Lakers", "football", "#1d4e89"),
  team("coyotes", "Mesa Grande", "Coyotes", "football", "#e0a800"),
  team("ravens", "Northgate", "Ravens", "volleyball", "#4b2e83"),
];

let next = 1;
const p = (jersey: string, first: string, last: string, callRate = 0, statLine: string | null = null): TeamPlayer => ({
  id: `p${next++}`,
  jersey,
  first,
  last,
  callRate,
  statLine,
});

const PLAYERS: Record<string, TeamPlayer[]> = {
  mariners: [
    p("4", "Jeremiah", "Smith", 22, "PTS 18.2, REB 6.1, AST 3.4"),
    p("30", "Grady", "Fennimore", 9.5, "PTS 8.8, REB 7.0"),
    p("14", "Luis", "Reyes"),
    p("2", "Andre", "Whitcombe", 12, "PTS 11.0, AST 5.2"),
    p("21", "Kofi", "Marchetti", 6, "PTS 6.4"),
  ],
  lions: [
    p("22", "Caleb", "Smith", 4, "PTS 3.1, REB 1.2"),
    p("10", "Daniel", "Okafor", 14, "PTS 13.5, REB 8.2"),
    p("11", "Samuel", "Okafor", 11, "PTS 10.9, REB 9.4"),
    p("5", "Nico", "Fenimore", 2, "PTS 1.8"),
    p("3", "Mateo", "Reyes"),
    p("24", "Bryce", "Halvorsen", 7, "PTS 7.7"),
  ],
  friars: [p("1", "Elias", "Brandt", 10, "PTS 12.0"), p("12", "Owen", "Castellano", 5, "PTS 4.0")],
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function CreateGameDemo() {
  const router = useRouter();
  const state = useSearchParams().get("state");
  const [mariners, lions, friars, lakers] = SAMPLE_TEAMS;
  const initial =
    state === "picked" || state === "schedule"
      ? { home: mariners, away: lions, scheduling: state === "schedule" }
      : state === "neutral"
        ? { home: mariners, away: lions, neutral: true }
        : state === "sports"
          ? { home: mariners, away: lakers }
          : state === "none"
            ? { home: friars, away: mariners }
            : undefined;

  return (
    <div className="bg-booth flex min-h-screen flex-col">
      <TopBar
        tabs={<NavTabs items={sampleTabs} current="" label="Main" />}
        actions={
          <>
            <ButtonLink href="/dev/styleguide/create-game">Create game</ButtonLink>
            <ProfileButton initials={sampleUser.initials} />
          </>
        }
      />
      <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-block pb-section">
        <MotionRoot>
          <CreateGame
            key={state ?? "empty"}
            teams={SAMPLE_TEAMS}
            initial={initial}
            actions={{
              playersFor: async (id) => {
                await wait(150);
                return PLAYERS[id] ?? [];
              },
              uploadHref: () => "/dev/styleguide/teams?state=create",
              schedule: async ({ startsAt }) => {
                await wait(600);
                router.push(`/dev/styleguide/games?scheduled=${encodeURIComponent(startsAt.toISOString())}`);
                return { ok: true };
              },
              start: ({ home, away, neutral }) => router.push(`/dev/styleguide/start-game?home=${home.id}&away=${away.id}${neutral ? "&neutral=1" : ""}`),
            }}
          />
        </MotionRoot>
      </main>
      <BottomBar />
    </div>
  );
}
