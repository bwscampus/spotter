"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ds/Button";
import { RosterForm, type FoundTeam, type RosterView } from "@/components/onboarding/RosterForm";
import type { BoardPlayer, FirstBoard, TeamDraft } from "@/lib/firstBoard";

// Fake reading and saving: nothing is sent or stored. Every name is made up.
// A file whose name has "fail" in it can't be read; "noname" leaves the team
// unnamed so the screen asks; "stats" is a stats sheet; "both" has two teams.
// ?state= opens straight on a view.
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const p = (
  number: string,
  first: string,
  last: string,
  position: string,
  grade: string,
  height: string,
  weight: string,
  statLine: string | null = null,
  flag: string | null = null,
): BoardPlayer => ({
  number,
  first,
  last,
  position,
  grade,
  height,
  weight,
  statLine,
  flag,
});

const PLAYERS: BoardPlayer[] = [
  p("0", "Marcus", "Okafor", "QB, DB", "Sr.", "6'1\"", "185", "1,412 pass yds, 14 TD"),
  p("00", "Dante", "Velasquez", "WR, S", "Jr.", "5'11\"", "170", "38 rec, 612 yds"),
  p("2", "Tobias", "Lindqvist", "RB, LB", "So.", "5'9\"", "190", "88 car, 455 yds"),
  p("5", "Elijah", "Brennan-Moss", "WR, DB", "Sr.", "6'0\"", "175", "21 rec, 340 yds, 3 INT"),
  p("7", "Owen", "Harrow", "TE, DE", "Sr.", "6'3\"", "220", "6.5 sacks", "Shares #7 with Wesley Harrow"),
  p("7", "Wesley", "Harrow", "OL, DL", "Fr.", "6'2\"", "245", null, "Shares #7 with Owen Harrow"),
  p("11", "Rafael", "Quintanilla", "QB", "Jr.", "6'2\"", "195"),
  p("14", "Kenji", "Albright", "WR, CB", "Jr.", "5'10\"", "165", "4 INT"),
  p("22", "Isaiah", "Ferreira", "RB", "Sr.", "5'8\"", "185", "102 car, 701 yds, 9 TD"),
  p("34", "Caleb", "Nwosu", "FB, LB", "Sr.", "6'0\"", "215", "61 tackles"),
  p("44", "Theo", "Marchand", "LB", "Jr.", "5'11\"", "200", "47 tackles", "Name was hard to read: check the spelling"),
  p("52", "Mateo", "Szymanski", "OL, DL", "Jr.", "6'1\"", "260"),
  p("77", "Grant", "Delacroix Jr.", "OL", "Sr.", "6'4\"", "285"),
];

const BOARD: FirstBoard = {
  name: "Lakeview",
  mascot: "Lakers",
  sport: "football",
  season: "2026-27",
  players: PLAYERS,
  notes: ["#40 Jordyn Achebe is in the stats but not on the roster.", "Two players wear #7.", "One name was hard to read: #44."],
};

const FULL: TeamDraft = { name: "Lakeview", mascot: "Lakers", sport: "football", season: "2026-27", color: "#1d4e89" };
const UNNAMED: TeamDraft = { name: null, mascot: null, sport: null, season: "2026-27", color: null };

const FAILED = "This looks like a schedule, so it doesn't have the players. Drop the team's roster or its stats sheet.";

const found = (draft: TeamDraft, more: Partial<FoundTeam> = {}): FoundTeam => ({
  label: "Lakeview Lakers",
  from: "roster",
  players: PLAYERS.map(({ number, first, last }) => `#${number} ${first} ${last}`),
  draft,
  ...more,
});
const STATS = [found({ ...FULL, mascot: null }, { from: "stats" })];
const BOTH = [found(FULL), found({ ...FULL, name: "Seaview", mascot: "Gulls", color: "#0b6e4f" }, { label: "Seaview Gulls" })];

function initialView(state: string | null): RosterView {
  if (state === "stats") return { kind: "stats", which: 0 };
  if (state === "both") return { kind: "pick" };
  if (state === "added") return { kind: "added", board: BOARD };
  if (state === "reading") return { kind: "reading", step: "read", given: "photo" };
  if (state === "ask") return { kind: "ask", draft: UNNAMED };
  if (state === "ask-mascot") return { kind: "ask", draft: { ...FULL, mascot: null } };
  if (state === "ask-color") return { kind: "ask", draft: { ...FULL, color: null } };
  if (state === "board") return { kind: "board", board: BOARD };
  if (state === "failed") return { kind: "failed", message: FAILED };
  return { kind: "drop" };
}

export function RosterDemo() {
  const state = useSearchParams().get("state");
  const [finished, setFinished] = useState<string | null>(null);
  const [round, setRound] = useState(0);

  if (finished) {
    return (
      <div className="w-full max-w-[840px]">
        <p className="text-lead">{finished}</p>
        <Button className="mt-6" variant="quiet" onClick={() => (setFinished(null), setRound((r) => r + 1))}>
          Try it again
        </Button>
      </div>
    );
  }

  return (
    <RosterForm
      key={`${state}-${round}`}
      initial={initialView(state)}
      initialTeams={state === "both" ? BOTH : state === "stats" ? STATS : []}
      inTeams={state === "added"}
      actions={{
        read: async ({ files, text }) => {
          await wait(2200);
          const names = files.map((file) => file.name.toLowerCase()).join(" ") + (text ?? "");
          if (names.includes("fail")) return { ok: false, message: FAILED };
          return { ok: true, teams: names.includes("stats") ? STATS : names.includes("both") ? BOTH : [found(names.includes("noname") ? UNNAMED : FULL)] };
        },
        build: async (team) => {
          await wait(1200);
          return { ok: true, board: { ...BOARD, ...team } };
        },
        finish: async (how) => {
          await wait(400);
          setFinished(
            how === "home"
              ? "Saved. The real page goes on to Home."
              : how === "fix"
                ? "Saved. The real page opens Teams to fix it."
                : "Skipped. The real page goes on to Home.",
          );
          return { ok: true };
        },
      }}
    />
  );
}
