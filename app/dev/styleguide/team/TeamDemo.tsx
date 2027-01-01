"use client";

import { useSearchParams } from "next/navigation";
import { ButtonLink } from "@/components/ds/Button";
import { BottomBar, TopBar } from "@/components/ds/Chrome";
import { ProfileButton } from "@/components/ds/ProfileButton";
import { NavTabs } from "@/components/ds/Tabs";
import { TeamPage, type UploadQuestion, type UploadView } from "@/components/team/TeamPage";
import type { PlayerRow } from "@/lib/players";
import { sampleTabs, sampleUser } from "../sample";
import { TeamInfo } from "@/components/team/TeamInfo";

// A team's page with made-up players: nothing is read or saved. ?state=
// reading | ask | notes opens on that view; team-info shows the coach and
// storylines block (live-screen mockups, Dec 3). Every name is made up.
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let next = 100;
const p = (
  jersey: string,
  first: string,
  last: string,
  position: string,
  grade: string,
  height: string,
  weight: string,
  stats: string[] = [],
  storylines: string[] = [],
  pronunciation: string | null = null,
): PlayerRow => ({ id: `p${next++}`, jersey, first, last, position, grade, height, weight, pronunciation, stats, storylines });

const PLAYERS: PlayerRow[] = [
  p(
    "0",
    "Marcus",
    "Okafor",
    "QB, DB",
    "Sr.",
    "6'1\"",
    "185",
    ["Passing: YDS 1,412, TD 14, INT 3"],
    ["Three-year starter", "Committed to Bayside College"],
    "oh-KAH-for",
  ),
  p("00", "Dante", "Velasquez", "WR, S", "Jr.", "5'11\"", "170", ["Receiving: REC 38, YDS 612, TD 6"], [], "vel-ah-SKEZ"),
  p("2", "Tobias", "Lindqvist", "RB, LB", "So.", "5'9\"", "190", ["Rushing: ATT 88, YDS 455"], ["Brother of former captain Erik Lindqvist"]),
  p("7", "Owen", "Harrow", "TE, DE", "Sr.", "6'3\"", "220", ["Defense: SACKS 6.5"], []),
  p("7", "Wesley", "Harrow", "OL, DL", "Fr.", "6'2\"", "245"),
  p("11", "Rafael", "Quintanilla", "QB", "Jr.", "6'2\"", "195", [], [], "keen-tah-NEE-yah"),
  p("22", "Isaiah", "Ferreira", "RB", "Sr.", "5'8\"", "185", ["Rushing: ATT 102, YDS 701, TD 9"], ["Led the league in rushing as a junior"]),
  p("44", "Theo", "Marchand", "LB", "Jr.", "5'11\"", "200", ["Defense: TKL 47"]),
];

const ASK: UploadQuestion = {
  kind: "roster",
  changes: { removed: ["#7 Wesley Harrow"], changed: ["Marcus Okafor: number 0 to 10", "Rafael Quintanilla: class Jr. to Sr."], season: null },
};

const ok = async () => {
  await wait(250);
  return { ok: true as const };
};

export function TeamDemo() {
  const state = useSearchParams().get("state");
  const view: UploadView =
    state === "reading" ? { kind: "reading", step: "read", given: "pdf" } : state === "ask" ? { kind: "ask", about: ASK } : { kind: "idle" };
  const notes =
    state === "notes" ? ["#40 Jordyn Achebe is in the stats but not on the roster.", "Nothing about Seaview Gulls was used here: that's another team."] : [];
  return (
    <div className="bg-booth flex min-h-screen flex-col">
      <TopBar
        tabs={<NavTabs items={sampleTabs} current="Teams" label="Main" />}
        actions={
          <>
            <ButtonLink href="/dev/styleguide/team">Create game</ButtonLink>
            <ProfileButton initials={sampleUser.initials} />
          </>
        }
      />
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-gutter pt-block pb-block">
        <TeamPage
          title="Lakeview Lakers 2026-27"
          players={PLAYERS}
          initialView={view}
          initialNotes={notes}
          teamInfo={
            state === "team-info" ? (
              <TeamInfo
                initial={{
                  color: null,
                  coach: "Renata Vasquez",
                  cards: [
                    {
                      kind: "quarters",
                      title: "Score by quarter",
                      side: null,
                      lines: [],
                      table: {
                        cols: ["", "1st", "2nd", "3rd", "4th"],
                        rows: [
                          ["Lakeview", "71", "96", "58", "80"],
                          ["Opponents", "35", "49", "44", "38"],
                        ],
                      },
                    },
                    {
                      kind: "stats",
                      title: "Team stats",
                      side: null,
                      lines: [],
                      table: {
                        cols: [],
                        rows: [
                          ["Total yards", "398.4"],
                          ["Rushing", "214.0"],
                          ["Third down", "44%"],
                        ],
                      },
                    },
                    { kind: "notes", title: "Team notes", side: null, lines: ["Scored first in 8 of 9 games"], table: null },
                  ],
                  storylines: ["Won 9 straight at home dating to last season", "Okafor has thrown a TD in every game", "First playoff berth since 2019"],
                }}
                stories={[
                  { key: "milestone", headline: "Okafor is 88 passing yards from 2,000", support: "1,912 career passing yards, averaging 201.5 this season" },
                  { key: "streak", headline: "Lakers have won four straight", support: "Last loss: Oct 2 at Ridgeline, 14-20" },
                  { key: "leader", headline: "Okafor leads the Lakers with 1,410 passing yards", support: "Next best: Bell, 96" },
                  { key: "high", headline: "Lakers' season high: 45 vs. Cedar Falls", support: "Sep 18 vs. Cedar Falls, 45-10. They average 29.3" },
                ]}
                save={async (patch) => ({
                  ok: true,
                  notes: { cards: [], color: patch.color ?? null, coach: patch.coach ?? null, storylines: patch.storylines ?? [] },
                })}
              />
            ) : undefined
          }
          actions={{
            update: ok,
            remove: ok,
            add: async (player, id) => {
              await wait(250);
              return { ok: true, player: { ...player, id: id ?? `p${next++}` } };
            },
          }}
          upload={{
            read: async () => {
              await wait(1500);
              return { ok: true, ask: ASK };
            },
            apply: async () => {
              await wait(800);
              return { ok: true, players: PLAYERS, notes: ["Not in the new roster, so taken off: #7 Wesley Harrow."] };
            },
          }}
        />
      </main>
      <BottomBar />
    </div>
  );
}
