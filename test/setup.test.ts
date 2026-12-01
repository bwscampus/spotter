import { readFileSync } from "node:fs";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// =============================================================================
// Setup (build phase 5): the rules behind the four steps, with no browser and
// no database. The route and the SQL are in test/db/setup.test.ts and the
// screens themselves in e2e/setup.spec.ts.
// =============================================================================

vi.mock("next/navigation", () => ({ usePathname: () => "/setup/about", useRouter: () => ({ replace: () => undefined, push: () => undefined, refresh: () => undefined }) }));

const { SetupFrame, SETUP_STEPS, stepHref } = await import("@/components/setup/SetupFrame");
const { AboutStep } = await import("@/components/setup/AboutStep");
const {
  cleanDisplayName,
  DEFAULT_CHOICES,
  nameToUse,
  readProfileChange,
  SEAT_LABELS,
  seatNote,
  SETUP_SPORTS,
  SOON_SPORTS,
  SPORT_BOARDS,
  TEMPLATE_CHOICES,
  templateForSport,
  templateSports,
} = await import("@/lib/setup/choices");
const { defaultTemplate } = await import("@/lib/board/layout");
const { seatFor } = await import("@/lib/board/seat");
const { ANNOUNCER_ROLES } = await import("@/lib/onboarding/about");
const { buildPracticeGame, practiceNames, practiceSport } = await import("@/lib/practice/practiceGame");
const { DEMO_BASKETBALL_STORIES } = await import("@/lib/practice/stories");
const { ONBOARDING_PATH } = await import("@/lib/server/pageUser");
const { SpotterEngine } = await import("@/lib/matching/SpotterEngine");
const { speechResults } = await import("@/lib/demo/webSpeech");

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");

describe("what can be picked", () => {
  it("offers the five launch sports, and lists the rest as coming soon (docs/SPEC.md section 3)", () => {
    expect([...SETUP_SPORTS]).toEqual(["football", "basketball", "ice_hockey", "volleyball", "baseball"]);
    expect([...SOON_SPORTS].sort()).toEqual(["lacrosse", "soccer", "softball", "water_polo"]);
    for (const sport of SETUP_SPORTS) expect(SPORT_BOARDS[sport]).toMatch(/^Boards?: /);
  });

  it("words the five seats the spec's way, and spells it color", () => {
    expect(ANNOUNCER_ROLES.map((role) => SEAT_LABELS[role])).toEqual(["PA", "TV play-by-play", "TV color", "Radio play-by-play", "Radio color"]);
  });

  it("says what the boxes will show for the seats picked, and it matches what the board really does", () => {
    expect(seatNote([])).toMatch(/Pick your seat/);
    expect(seatNote(["public_address"])).toMatch(/number, name and pronunciation/);
    expect(seatFor(["public_address"])).toBe("pa");
    expect(seatNote(["public_address", "tv_pbp"])).toMatch(/pronunciation, stats and a storyline/);
    expect(seatFor(["public_address", "tv_pbp"])).toBe("pbp");
  });

  it("has three templates for football and three for basketball, the board's own default first", () => {
    expect(TEMPLATE_CHOICES.football.map((choice) => choice.code)).toEqual(["F1", "F2", "F3"]);
    expect(TEMPLATE_CHOICES.basketball.map((choice) => choice.code)).toEqual(["B1", "B2", "B3"]);
    expect(TEMPLATE_CHOICES.football[0].code).toBe(defaultTemplate("football"));
    expect(TEMPLATE_CHOICES.basketball[0].code).toBe(defaultTemplate("basketball"));
  });

  it("offers templates only for the sports that have them", () => {
    expect(templateSports(["basketball", "football", "ice_hockey"])).toEqual(["football", "basketball"]);
    expect(templateSports(["ice_hockey", "baseball"])).toEqual([]);
  });
});

describe("an account's choices", () => {
  it("default to the sport's own board and the home team on the right (Jed, Nov 30)", () => {
    expect(DEFAULT_CHOICES).toEqual({ displayName: null, footballTemplate: null, basketballTemplate: null, homeSide: "right" });
    expect(templateForSport(DEFAULT_CHOICES, "football")).toBeNull();
  });

  it("give a game its sport's template, and nothing for a sport with no choice", () => {
    const choices = { footballTemplate: "F3", basketballTemplate: "B2" } as const;
    expect(templateForSport(choices, "football")).toBe("F3");
    expect(templateForSport(choices, "basketball")).toBe("B2");
    expect(templateForSport(choices, "ice_hockey")).toBeNull();
    expect(templateForSport(choices, null)).toBeNull();
  });

  it("keep a name tidy, and fall back to the sign-in's first name", () => {
    expect(cleanDisplayName("  Jed   Sandler ")).toBe("Jed Sandler");
    expect(cleanDisplayName("")).toBeNull();
    expect(cleanDisplayName("x".repeat(61))).toBeNull();
    expect(cleanDisplayName(7)).toBeNull();
    expect(nameToUse("Coach J", "Jed Sandler")).toBe("Coach J");
    expect(nameToUse(null, "Jed Sandler")).toBe("Jed");
    expect(nameToUse(null, null)).toBeNull();
  });
});

describe("what the profile route accepts", () => {
  it("takes only its four keys, each from a short list", () => {
    expect(readProfileChange({ display_name: " Jed ", football_template: "F2", basketball_template: "B3", court_home_side: "left" })).toEqual({
      display_name: "Jed",
      football_template: "F2",
      basketball_template: "B3",
      court_home_side: "left",
    });
    expect(readProfileChange({ football_template: "F2" })).toEqual({ football_template: "F2" });
  });

  it("reads an empty name as 'use my sign-in's name'", () => {
    expect(readProfileChange({ display_name: "" })).toEqual({ display_name: null });
    expect(readProfileChange({ display_name: null })).toEqual({ display_name: null });
  });

  it("refuses everything else: another key, a wrong value, the wrong sport's template, an id", () => {
    for (const bad of [
      null,
      [],
      {},
      "F1",
      { football_template: "B1" },
      { basketball_template: "F1" },
      { football_template: "F9" },
      { court_home_side: "middle" },
      { display_name: "x".repeat(61) },
      { display_name: 5 },
      { football_template: "F1", id: "someone-else" },
      { is_admin: true },
      { owner_id: "x", football_template: "F1" },
    ]) {
      expect(readProfileChange(bad), JSON.stringify(bad)).toBeNull();
    }
  });
});

describe("the basketball practice game", () => {
  const game = buildPracticeGame("basketball");
  const keys = new Set((game.board ?? []).map((player) => player.key));

  it("is Valley Ridge at Mesa Verde, 15 a side, made up", () => {
    expect(game.sport).toBe("basketball");
    expect([game.away.name, game.home.name]).toEqual(["Valley Ridge", "Mesa Verde"]);
    expect(game.board).toHaveLength(30);
  });

  it("offers practice names, and storylines, that are on its board", () => {
    for (const name of practiceNames("basketball")) expect(keys.has(name.key), name.name).toBe(true);
    for (const story of DEMO_BASKETBALL_STORIES) if (story.playerKey) expect(keys.has(story.playerKey), story.id).toBe(true);
    expect(practiceNames("football").map((name) => name.name)).toContain("Castellano");
  });

  it("keeps 00 and 0 as two players", () => {
    const zeros = (game.board ?? []).filter((player) => player.side === "A" && (player.no === "00" || player.no === "0"));
    expect(zeros.map((player) => player.last).sort()).toEqual(["Abara", "Pemberton"]);
  });

  it("opens the right box when a practice name is said, through the real matcher", () => {
    const engine = new SpotterEngine(game.watchlist, { sport: "basketball", teamCues: game.teamCues });
    const outcome = engine.process(speechResults("Villanueva pulls up from three", true, 0), 1);
    expect(outcome.display?.players.map((player) => player.last_name)).toEqual(["Villanueva"]);
  });

  it("falls back to football for any other sport", () => {
    expect(practiceSport("ice_hockey")).toBe("football");
    expect(practiceSport(null)).toBe("football");
    expect(practiceSport("basketball")).toBe("basketball");
  });
});

describe("the setup pages", () => {
  it("live at /setup/about, /template, /try and /done, and that is where a new account is sent", () => {
    expect(SETUP_STEPS.map(stepHref)).toEqual(["/setup/about", "/setup/template", "/setup/try", "/setup/done"]);
    expect(ONBOARDING_PATH).toBe("/setup");
    expect(readFileSync("next.config.ts", "utf8")).toContain('{ source: "/onboarding", destination: "/setup", permanent: false }');
  });

  it("show where you are: steps before this one are ticked, this one is marked as the current step", () => {
    const html = renderToStaticMarkup(h(SetupFrame, { step: "try", children: "x" }));
    const items = [...html.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((match) => text(match[0]).trim());
    expect(items).toEqual(["✓ ABOUT YOU (done)", "✓ TEMPLATE (done)", "3 TRY IT", "4 DONE"]);
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
    expect(html).toContain('action="/auth/signout"');
  });

  it("About you is real controls: a labelled name, pressed-or-not chips, and no error until Continue is pressed", () => {
    const html = renderToStaticMarkup(h(AboutStep, { initial: { name: "Jed", nameFromAccount: true, sports: ["football"], otherSports: [], roles: ["tv_pbp"] } }));
    expect(html).toContain('<label for="setup-name"');
    expect(html).toMatch(/<input[^>]*id="setup-name"[^>]*value="Jed"/);
    expect(html).toContain("From your Google account.");
    expect(html).toMatch(/<button type="button" aria-pressed="true"[^>]*>[\s\S]*?Football<\/button>/);
    expect(html).toMatch(/<button type="button" aria-pressed="false"[^>]*>[\s\S]*?Basketball<\/button>/);
    expect(html).toMatch(/<button type="button" aria-pressed="true"[^>]*>[\s\S]*?TV play-by-play<\/button>/);
    expect(html).not.toContain("Pick at least one sport");
    const page = text(html);
    expect(page).toContain("STEP 1 OF 3 · ABOUT YOU");
    expect(page).toContain("Boards: F1 Position boxes, F2 Formation, F3 Number order.");
    expect(page).not.toMatch(/install|Get the app/i);
  });

  it("doesn't say the name came from Google when it didn't", () => {
    const html = renderToStaticMarkup(h(AboutStep, { initial: { name: "", nameFromAccount: false, sports: [], otherSports: [], roles: [] } }));
    expect(html).not.toContain("From your Google account.");
    expect(text(html)).toContain("Pick a sport to see which boards you'll get.");
  });
});
