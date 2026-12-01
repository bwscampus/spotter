import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { UploadTermsProvider } from "@/components/auth/UploadTerms";
import { UploadFlow, type UploadFlowProps } from "@/components/teams/upload/UploadFlow";
import { EMPTY_TEAM, hasSeasonStats, savedRow, withSeasonStats, type SavedSeason, type TeamDraft } from "@/lib/rosters/editor";
import type { RosterPlayer } from "@/lib/rosters/types";
import { fromSaveGame, toSaveGame, type ScheduleGame } from "@/lib/schedule/types";

// Adding or updating a team (build phase 7b, design: T-Upload): the first
// step's words and controls, and the rules the old team page's tests held
// that the new upload still uses. Made-up schools and players.

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined, replace: () => undefined, refresh: () => undefined }) }));

const TEAM_ID = "8f3c2c1e-5b0a-4a8e-9d57-3c4f1e2a9b10";
const team: TeamDraft = { ...EMPTY_TEAM, school: "Harborview", mascot: "Gulls", sport: "football", level: "varsity", season: "26-27" };

const player = (jersey: string, last_name: string, extra: Partial<RosterPlayer> = {}): RosterPlayer => ({
  jersey,
  first_name: "Sam",
  last_name,
  position: "WR",
  grade: null,
  height: null,
  weight: null,
  pronunciations: [],
  spot_mode: "normal",
  flags: [],
  ...extra,
});

const numbers = (stats: Record<string, number>): SavedSeason => ({ season_stats: stats, season_lines: [], stats_as_of: "2026-10-20" });

const game = (date: string, opponent: string, teamScore: number | null, opponentScore: number | null): ScheduleGame => ({
  date,
  opponent,
  site: "H",
  teamScore,
  opponentScore,
  league: false,
});

function render(props: Partial<UploadFlowProps> = {}): string {
  const all: UploadFlowProps = { rosterId: null, team: { ...EMPTY_TEAM, sport: "football" }, players: [], savedGames: null, back: null, ...props };
  return renderToStaticMarkup(
    createElement(UploadTermsProvider, { accepted: true } as ComponentProps<typeof UploadTermsProvider>, createElement(UploadFlow, all)),
  );
}

describe("the upload's first step", () => {
  it("asks for the school and sport, takes files or a paste, and says the files aren't kept", () => {
    const html = render();
    expect(html).toContain(">Add a team</h1>");
    expect(html).toMatch(/<label[^>]*for="up-school"[^>]*>School<\/label>/);
    expect(html).toMatch(/<label[^>]*for="up-sport"[^>]*>Sport<\/label>/);
    expect(html).toContain("Drop a roster, stats or schedule: PDF, photo, spreadsheet or pasted text.");
    expect(html).toContain("UP TO 20 MB EACH · 10 FILES MAX");
    expect(html).toMatch(/<input[^>]*type="file"[^>]*multiple=""/);
    expect(html).toContain("Files are read, then deleted. We never store them.");
    expect(html).toContain("Or paste a table");
    expect(html).toContain("WHAT WE PULL OUT");
    expect(html).toMatch(/<button[^>]*>Read files<\/button>/);
  });

  it("shows the four steps, with Drop the current one", () => {
    const html = render();
    expect(html).toMatch(/<li aria-current="step"[^>]*>.*Drop<\/li>/);
    for (const step of ["Reading", "Review", "Saved"]) expect(html).toContain(step);
  });

  it("names the team being updated, and Cancel goes back to it", () => {
    const html = render({ rosterId: TEAM_ID, team, players: [{ player: player("4", "Ardent"), season: null }], savedGames: 9 });
    expect(html).toContain(">Update Harborview</h1>");
    expect(html).toContain(`href="/teams/${TEAM_ID}"`);
    expect(html).toContain('value="Harborview"');
  });
});

describe("the schedule", () => {
  it("turns a saved game back into the game the panel reads", () => {
    const saved = game("2026-10-02", "Millbrook", null, null);
    expect(fromSaveGame(toSaveGame(saved))).toEqual(saved);
  });
});

describe("a player's season stats", () => {
  it("count when there are numbers or lines", () => {
    expect(hasSeasonStats(null)).toBe(false);
    expect(hasSeasonStats({ season_stats: {}, season_lines: [], stats_as_of: null })).toBe(false);
    expect(hasSeasonStats({ season_stats: { rush_yds: 410 }, season_lines: [], stats_as_of: null })).toBe(true);
    expect(hasSeasonStats({ season_stats: null, season_lines: ["12 kills, 4 aces"], stats_as_of: null })).toBe(true);
  });

  it("take what a stats save wrote, by jersey and surname, and clear everyone it did not name", () => {
    const rows = [savedRow(player("4", "Ardent"), numbers({ rec: 3 })), savedRow(player("11", "Brask"), numbers({ tkl: 9 }))];
    const next = withSeasonStats(rows, [{ jersey: "4", last_name: "ARDENT", stats: { rec: 12 }, lines: [] }], "2026-10-27");
    expect(next[0].season).toEqual({ season_stats: { rec: 12 }, season_lines: [], stats_as_of: "2026-10-27" });
    // set_season_stats clears a player it was not sent, so the table does too.
    expect(next[1].season).toBeNull();
    // Nothing in the roster changed, so neither row is marked edited.
    expect(next.map((row) => row.edited)).toEqual(rows.map((row) => row.edited));
    expect(next.map((row) => row.key)).toEqual(rows.map((row) => row.key));
  });
});
