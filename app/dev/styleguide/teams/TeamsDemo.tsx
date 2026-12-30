"use client";

import { useSearchParams } from "next/navigation";
import { Button, ButtonLink } from "@/components/ds/Button";
import { UploadRow } from "@/components/ds/Boxes";
import { BottomBar, TopBar } from "@/components/ds/Chrome";
import { ProfileButton } from "@/components/ds/ProfileButton";
import { NavTabs } from "@/components/ds/Tabs";
import { TeamsList } from "@/components/teams/TeamsList";
import type { TeamRow } from "@/lib/teams";
import { sampleTabs, sampleUser } from "../sample";

// The Teams tab with made-up teams: nothing is read or deleted. ?state=empty
// shows the page before there's a team; ?state=create opens Add a team's drop box.
const DAY = 24 * 60 * 60 * 1000;

function sampleTeams(now: number): TeamRow[] {
  const ago = (days: number) => new Date(now - days * DAY - 60_000).toISOString();
  const part = (days: number | null) => ({ has: days !== null, at: days === null ? null : ago(days) });
  const team = (
    id: string,
    school: string,
    mascot: string | null,
    sport: string,
    color: string | null,
    roster: number | null,
    stats: number | null,
    schedule: number | null,
    gamesCalled: number,
  ): TeamRow => ({
    id,
    school,
    mascot,
    sport,
    season: "2026-27",
    color,
    roster: part(roster),
    stats: part(stats),
    schedule: part(schedule),
    gamesCalled,
    gamesScheduled: id === "b" ? 1 : 0,
    live: false,
    updatedAt: ago(Math.min(...[roster, stats, schedule].filter((d): d is number => d !== null))),
  });
  return [
    team("a", "Lakeview", "Lakers", "football", "#1d4e89", 0, 0, 0, 4),
    team("b", "Harbor Point", "Pirates", "basketball", "#8b1e2d", 1, 1, null, 2),
    team("c", "Mesa Grande", "Coyotes", "football", "#e0a800", 3, 12, 3, 6),
    team("d", "St. Brendan", "Friars", "basketball", "#2f6b3a", 11, 11, 11, 9),
    team("e", "Northgate", "Ravens", "volleyball", "#4b2e83", 6, null, null, 0),
    team("f", "Coastline Prep", "Mariners", "football", null, 40, 40, 2, 11),
  ];
}

export function TeamsDemo({ now }: { now: number }) {
  const state = useSearchParams().get("state");
  const empty = state === "empty";
  return (
    <div className="bg-booth flex min-h-screen flex-col">
      <TopBar
        tabs={<NavTabs items={sampleTabs} current="Teams" label="Main" />}
        actions={
          <>
            <ButtonLink href="/dev/styleguide/teams">Create game</ButtonLink>
            <ProfileButton initials={sampleUser.initials} />
          </>
        }
      />
      <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-block pb-block">
        <TeamsList
          teams={empty ? [] : sampleTeams(now)}
          now={now}
          onDelete={() => {}}
          creating={state === "create"}
          create={(close) => (
            <div className="flex flex-col gap-4">
              <UploadRow title="Drop a roster here" hint="PDF, photo, spreadsheet or CSV. Up to 10 files." />
              <div className="flex items-center justify-between gap-6">
                <p className="text-slate">Your files are read to build your board, then deleted.</p>
                <Button variant="quiet" onClick={close}>
                  Cancel
                </Button>
              </div>
            </div>
          )}
          empty={
            <div className="flex flex-col gap-6">
              <p className="text-lead text-slate">No teams yet. Drop a roster and the team is made for you.</p>
              <UploadRow title="Drop a roster here" hint="PDF, photo, spreadsheet or CSV. Up to 10 files." />
              <p className="text-slate">Your files are read to build your board, then deleted.</p>
            </div>
          }
        />
      </main>
      <BottomBar />
    </div>
  );
}
