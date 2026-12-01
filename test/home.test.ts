import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// =============================================================================
// Home (build phase 6): the checklist, the next game's prep rows and the
// upcoming list, as plain functions, and the checklist as markup. The page
// itself is in e2e/home.spec.ts. Made-up teams only.
// =============================================================================

vi.mock("next/navigation", () => ({ usePathname: () => "/home", useRouter: () => ({ push: () => undefined, refresh: () => undefined }) }));

const { boardLabel, checklist, prepRows, prepTag, startable, teamToCheck, untilText, upcoming } = await import("@/lib/home/home");
const { Checklist } = await import("@/components/home/Checklist");

import type { Draft } from "@/lib/game/drafts";
import type { TeamSummary } from "@/lib/rosters/types";

const TODAY = "2026-12-01";

function team(id: string, school: string, extra: Partial<TeamSummary> = {}): TeamSummary {
  return {
    id,
    school,
    mascot: null,
    sport: "football",
    gender: null,
    level: null,
    season: null,
    updated_at: "2026-11-28T00:00:00.000Z",
    playerCount: 40,
    statsAsOf: "2026-11-28",
    hasStats: true,
    hasSchedule: false,
    color: null,
    missingPronunciations: 0,
    ...extra,
  };
}

function draft(id: string, gameDate: string, awayId: string | null, homeId: string | null, extra: Partial<Draft> = {}): Draft {
  return {
    id,
    gameDate,
    sport: "football",
    awayId,
    homeId,
    awaySchool: awayId ? "Valley Ridge" : null,
    homeSchool: homeId ? "Harbor Prep" : null,
    wearing: { away: null, home: null },
    share: false,
    ...extra,
  };
}

const VR = team("vr", "Valley Ridge");
const HP = team("hp", "Harbor Prep", { missingPronunciations: 2 });

describe("the checklist", () => {
  const states = (items: ReturnType<typeof checklist>) => items.map((item) => `${item.id}:${item.state}`);

  it("starts with the account done and the first team next, the rest waiting", () => {
    const items = checklist({ onboarded: true, teams: [], drafts: [], nextDraftHref: null });
    expect(states(items)).toEqual(["account:done", "first_team:next", "second_team:later", "names:later", "game:later", "call:later"]);
    expect(items[1].action).toEqual({ label: "Add team", href: "/teams/new" });
    expect(items[3].action).toEqual({ label: "After upload" });
  });

  it("moves on as teams are added, and sends 'Check pronunciations' to the team with the most missing", () => {
    const one = checklist({ onboarded: true, teams: [VR], drafts: [], nextDraftHref: null });
    expect(states(one).slice(1, 3)).toEqual(["first_team:done", "second_team:next"]);
    const two = checklist({ onboarded: true, teams: [VR, HP], drafts: [], nextDraftHref: null });
    expect(states(two)).toEqual(["account:done", "first_team:done", "second_team:done", "names:next", "game:later", "call:later"]);
    expect(two[3].action).toEqual({ label: "Check names", href: "/teams/hp" });
  });

  it("marks names checked only when both teams are in and none is missing a pronunciation", () => {
    expect(checklist({ onboarded: true, teams: [VR], drafts: [], nextDraftHref: null })[3].state).toBe("later");
    expect(teamToCheck([])).toBeNull();
    expect(checklist({ onboarded: true, teams: [], drafts: [], nextDraftHref: null })[3].state).not.toBe("done");
    expect(teamToCheck([VR, HP])?.id).toBe("hp");
    const allSet = checklist({ onboarded: true, teams: [VR, team("hp", "Harbor Prep")], drafts: [], nextDraftHref: null });
    expect(states(allSet).slice(3)).toEqual(["names:done", "game:next", "call:later"]);
  });

  it("doesn't guess when the games couldn't be read: those two steps say so, with no button", () => {
    const items = checklist({ onboarded: true, teams: [VR, team("hp", "Harbor Prep")], drafts: [], nextDraftHref: null, draftsLoaded: false });
    expect(states(items).slice(4)).toEqual(["game:later", "call:later"]);
    expect(items[4].action).toEqual({ label: "Couldn't load" });
  });

  it("counts a game made as done, and the last step opens it", () => {
    const items = checklist({ onboarded: true, teams: [VR, team("hp", "Harbor Prep")], drafts: [{ id: "d1" }], nextDraftHref: "/games/new?draft=d1" });
    expect(states(items).slice(4)).toEqual(["game:done", "call:next"]);
    expect(items[5].action).toEqual({ label: "Open game", href: "/games/new?draft=d1" });
  });

  it("is drawn as an ordered list: done ones ticked and said so, one button, on the next step only", () => {
    const html = renderToStaticMarkup(h(Checklist, { name: "Dana", items: checklist({ onboarded: true, teams: [VR], drafts: [], nextDraftHref: null }) }));
    expect(html).toContain("WELCOME, DANA");
    // React puts comments between joined pieces of text; read it as text.
    expect(html.replace(/<!-- -->/g, "")).toContain("2 of 6");
    expect(html.match(/<li/g)).toHaveLength(6);
    expect(html.match(/<a /g)).toHaveLength(1);
    expect(html).toContain('href="/teams/new"');
    expect(html.match(/\(done\)/g)).toHaveLength(2);
    expect(html.match(/\(next\)/g)).toHaveLength(1);
  });
});

describe("the next game", () => {
  it("says how far off it is in words", () => {
    expect(untilText(TODAY, TODAY)).toBe("Today");
    expect(untilText("2026-12-02", TODAY)).toBe("Tomorrow");
    expect(untilText("2026-12-05", TODAY)).toBe("In 4 days");
    expect(untilText("2026-11-30", TODAY)).toBeNull();
    expect(untilText("not a date", TODAY)).toBeNull();
  });

  it("names the board it will open in: the account's choice, else the sport's default", () => {
    expect(boardLabel("football", null)).toBe("F1 Position boxes");
    expect(boardLabel("football", "F3")).toBe("F3 Number order");
    expect(boardLabel("basketball", "B2")).toBe("B2 Starters first");
    // A football choice means nothing for basketball.
    expect(boardLabel("basketball", "F2")).toBe("B1 Number lookup");
    expect(boardLabel("ice_hockey", null)).toBe("B1 Number lookup");
  });

  it("lists what's left: rosters, pronunciations with a link to fix them, and the mic check", () => {
    const rows = prepRows(draft("d1", "2026-12-04", "vr", "hp"), [VR, HP], TODAY);
    expect(rows).toEqual([
      { label: "Rosters and stats", value: "✓ BOTH TEAMS", tone: "ok" },
      { label: "Pronunciations", value: "2 MISSING · FIX", tone: "warn", href: "/teams/hp" },
      { label: "Mic check", value: "GAME DAY", tone: "quiet" },
    ]);
  });

  it("says which team is missing, and can't start until it's there", () => {
    const missing = draft("d2", "2026-12-04", "vr", null);
    expect(prepRows(missing, [VR], TODAY)[0]).toEqual({ label: "Rosters and stats", value: "NEEDS THE HOME TEAM", tone: "stop", href: "/teams/new" });
    expect(startable(missing, [VR], TODAY)).toBe(false);
    expect(startable(draft("d1", "2026-12-04", "vr", "hp"), [VR, HP], TODAY)).toBe(true);
  });

  it("warns when stats are old, and says the mic check is today on game day", () => {
    const old = team("vr", "Valley Ridge", { statsAsOf: "2026-10-01" });
    const rows = prepRows(draft("d1", TODAY, "vr", "hp"), [old, HP], TODAY);
    expect(rows[0].tone).toBe("warn");
    expect(rows[0].value).toMatch(/^STATS /);
    expect(rows.at(-1)).toEqual({ label: "Mic check", value: "TODAY", tone: "quiet" });
  });

  it("treats a booth partner's game as the host's: no team to add, nothing of ours to fix", () => {
    const booth = draft("d3", "2026-12-04", null, null, { awaySchool: "Valley Ridge", homeSchool: "Harbor Prep", booth: { gameId: "g9", hostLabel: "Pat", hostLive: false } });
    expect(prepRows(booth, [], TODAY).map((row) => row.label)).toEqual(["Rosters and stats", "Mic check"]);
    expect(startable(booth, [], TODAY)).toBe(true);
  });
});

describe("the upcoming games", () => {
  it("are the drafts still to come, soonest first, then any whose date passed without a start, newest first", () => {
    const list = upcoming(
      [draft("c", "2026-12-11", null, null), draft("a", "2026-11-20", null, null), draft("b", TODAY, null, null), draft("z", "2026-11-28", null, null)],
      TODAY,
    );
    expect(list.map((each) => each.id)).toEqual(["b", "c", "z", "a"]);
    expect(prepTag(draft("a", "2026-11-20", "vr", "hp"), [VR, HP], TODAY)).toEqual({ text: "DATE PASSED", tone: "quiet" });
  });

  it("each say where they stand", () => {
    expect(prepTag(draft("d1", "2026-12-04", "vr", "hp"), [VR, HP], TODAY)).toEqual({ text: "2 TO FIX", tone: "warn" });
    expect(prepTag(draft("d1", "2026-12-04", "vr", "hp"), [VR, team("hp", "Harbor Prep")], TODAY)).toEqual({ text: "READY", tone: "ok" });
    expect(prepTag(draft("d2", "2026-12-04", null, "hp"), [HP], TODAY)).toEqual({ text: "NEEDS AWAY TEAM", tone: "stop" });
  });
});
