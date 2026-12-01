import type { Page } from "@playwright/test";

// =============================================================================
// Made-up answers for the upload's three reading routes (build phase 7b), so
// the browser tests and the screenshots never call the paid AI reader.
// Made-up teams and players only.
// =============================================================================

export const player = (jersey: string, first: string, last: string, position: string, extra: Record<string, unknown> = {}) => ({
  jersey,
  first_name: first,
  last_name: last,
  position,
  grade: "11",
  height: "6-0",
  weight: null,
  pronunciations: [],
  spot_mode: "normal",
  flags: [],
  ...extra,
});

export const ROSTER_READ = {
  team: { school: "Harbor Prep", mascot: "Knights", sport: "football", gender: "boys", level: "varsity", season: "2026", color: "#6e1a2b" },
  players: [
    player("0", "Jaylen", "Cross", "WR"),
    player("00", "Devin", "Cross", "K"),
    player("10", "Julien", "Moreau", "QB", { pronunciations: ["mor-OH"] }),
    player("21", "Marcus", "Lee", "RB"),
    player("21", "Andre", "Lee", "LB"),
    player("44", "Diego", "Ferreira", "LB"),
    player("55", "Owen", "Brandt", "OL"),
    player("9", "Tobi", "Adeyemi-Walsh", "WR", { flags: ["unreadable"] }),
  ],
  warnings: [],
  format: "csv",
  route: "text",
};

export const statsRead = (team: string | null, blocks: Array<{ jersey: string | null; last_name: string; stats: Record<string, number> }>) => ({
  kind: "numbers",
  blocks,
  warnings: [],
  roster: [],
  format: "csv",
  route: "text",
  pages: 0,
  sport: "football",
  team,
});

export const STATS_READ = statsRead("Harbor Prep Football", [
  { jersey: "10", last_name: "Moreau", stats: { pass_yds: 1884, pass_td: 17 } },
  { jersey: "0", last_name: "Cross", stats: { rec: 38, rec_yds: 612 } },
  { jersey: "00", last_name: "Cross", stats: { fgm: 9 } },
  { jersey: "21", last_name: "Lee", stats: { rush_yds: 943 } },
  { jersey: null, last_name: "Ferriera", stats: { tkl: 14, sacks: 2 } },
]);

export const SCHEDULE_READ = {
  games: [
    { key: "g1", date: "2026-09-04", opponent: "Lakeshore", site: "H", teamScore: "35", opponentScore: "14", league: false, flags: [] },
    { key: "g2", date: "2026-12-11", opponent: "Valley Ridge", site: "A", teamScore: "", opponentScore: "", league: true, flags: [] },
  ],
  warnings: [],
  format: "text",
  route: "text",
};

/** The reading routes answer with these instead of calling the AI reader. */
export async function fakeReaders(page: Page, replies: { roster?: unknown; stats?: unknown; schedule?: unknown }, delayMs = 0) {
  for (const [kind, path] of [
    ["roster", "**/api/rosters/extract"],
    ["stats", "**/api/stats/extract"],
    ["schedule", "**/api/schedule/extract"],
  ] as const) {
    await page.route(path, async (route) => {
      if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
      const body = replies[kind];
      await route.fulfill(body ? { json: body } : { status: 422, json: { code: "no_players", error: "No players were found in this file." } });
    });
  }
}
