import { mkdirSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { missingForPracticeCall } from "../playwright.config";
import { makeAccount, seedAccount, type TestAccount } from "./session";
import { fakeReaders, ROSTER_READ, SCHEDULE_READ, STATS_READ, statsRead } from "./uploadFakes";

// =============================================================================
// Screenshots for a pull request (docs/BUILD_PROGRESS.md: every changed screen
// at 1440 x 900, website pages also at 390 wide). Not part of a normal test
// run, because it writes files into docs/screens. To take them:
//
//   SCREENSHOTS=phase-1 npm run test:e2e -- screenshots
//
// Add each phase's pages to SHOTS as the phase is built.
// =============================================================================

interface Shot {
  /** The file name, without ".png". */
  name: string;
  path: string;
  /** A website page is also taken at phone width. */
  phone?: boolean;
  /** Something to do before the picture, such as opening a modal. */
  before?: (page: import("@playwright/test").Page) => Promise<void>;
  /** The public website, seen by a visitor who isn't signed in (the home page sends a signed-in one to their own Home). */
  visitor?: boolean;
  /** Take the whole page even though `before` did something. */
  full?: boolean;
}

const SHOTS: Record<string, Shot[]> = {
  "phase-1": [
    { name: "components", path: "/dev/components", phone: true },
    {
      name: "components-modal",
      path: "/dev/components",
      before: async (page) => {
        await page.locator("#modal").getByRole("button", { name: "Delete team" }).click();
        await expect(page.getByRole("dialog")).toBeVisible();
      },
    },
    {
      name: "components-toast",
      path: "/dev/components",
      before: async (page) => {
        await page.locator("#toasts").getByRole("button", { name: "Error" }).click();
        await expect(page.getByText("Couldn't save your changes.")).toBeVisible();
        await page.locator("#toasts").scrollIntoViewIfNeeded();
      },
    },
  ],
};

/** Taps a player's box on the board by its label. An open box can cover its neighbours, so the tap goes to the box itself. */
const tapBox = (page: import("@playwright/test").Page, label: string) =>
  page.locator(`[data-testid="game-board"] [data-rest][aria-label="${label}"]:visible`).first().dispatchEvent("click");

SHOTS["phase-2"] = [
  { name: "board-idle", path: "/setup/try", before: async () => {} },
  {
    name: "board-three-open",
    path: "/setup/try",
    before: async (page) => {
      for (const label of ["#22 Marco Castellano", "#7 Theo Whitford", "#11 Luis Okonkwo"]) await tapBox(page, label);
    },
  },
  {
    name: "board-same-surname",
    path: "/setup/try",
    before: async (page) => {
      await tapBox(page, "#21 Rafael Duarte");
      await tapBox(page, "#6 Mateo Duarte");
    },
  },
  {
    name: "board-flipped-with-toast",
    path: "/setup/try",
    before: async (page) => {
      await tapBox(page, "#22 Marco Castellano");
      await tapBox(page, "#7 Theo Whitford");
      await page.keyboard.press("x");
      await page.getByRole("button", { name: /Flip possession/ }).click();
    },
  },
  {
    name: "board-roster-tab",
    path: "/setup/try",
    before: async (page) => {
      await page.getByRole("tab", { name: "Roster" }).click();
    },
  },
  {
    name: "board-game-menu",
    path: "/setup/try",
    before: async (page) => {
      await page.getByRole("button", { name: "Game" }).click();
    },
  },
  { name: "use-chrome", path: "/use-chrome", phone: true },
];

SHOTS["phase-3"] = [
  { name: "home", path: "/", phone: true, visitor: true },
  { name: "how-it-works", path: "/how-it-works", phone: true, visitor: true },
  { name: "demo", path: "/demo", phone: true, visitor: true },
  {
    name: "demo-two-open",
    path: "/demo",
    visitor: true,
    before: async (page) => {
      await page.getByRole("button", { name: "Castellano", exact: true }).click();
      await page.getByRole("button", { name: "Okonkwo", exact: true }).click();
    },
  },
  { name: "contact", path: "/contact", phone: true, visitor: true },
  {
    name: "contact-error",
    path: "/contact",
    phone: true,
    visitor: true,
    full: true,
    before: async (page) => {
      await page.getByLabel("Message", { exact: true }).fill("The Harbor Prep roster photo read 00 as 0.");
      await page.getByRole("button", { name: "Send message" }).click();
      await expect(page.getByText("Fix this to continue:")).toBeVisible();
    },
  },
  {
    name: "contact-sent",
    path: "/contact",
    phone: true,
    visitor: true,
    full: true,
    before: async (page) => {
      await page.getByLabel("Email", { exact: true }).fill("coach@example.com");
      await page.getByLabel("Message", { exact: true }).fill("The Harbor Prep roster photo read 00 as 0.");
      await page.getByRole("button", { name: "Send message" }).click();
      await expect(page.getByText("Got it. Thanks.")).toBeVisible();
    },
  },
  { name: "privacy", path: "/privacy", phone: true, visitor: true },
  { name: "terms", path: "/terms", phone: true, visitor: true },
  // Signed in: a visitor who isn't is sent to sign in before any address that isn't public.
  { name: "not-found", path: "/no-such-page", phone: true },
];

// The sign-in screens. Every address is made up, and no email is sent (playwright.config.ts).
const wrongPassword = async (page: import("@playwright/test").Page, address: string, times: number) => {
  for (let i = 0; i < times; i += 1) {
    await page.getByLabel("Email", { exact: true }).fill(address);
    await page.getByLabel("Password", { exact: true }).fill("hunter22");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: /doesn't match|Too many tries/ })).toBeVisible();
    await page.waitForTimeout(150);
  }
};

SHOTS["phase-4"] = [
  { name: "sign-in", path: "/sign-in", phone: true, visitor: true },
  {
    name: "sign-in-wrong-password",
    path: "/sign-in",
    phone: true,
    visitor: true,
    full: true,
    before: (page) => wrongPassword(page, `shot-wrong-${Date.now()}@example.test`, 3),
  },
  {
    name: "sign-in-too-many",
    path: "/sign-in",
    visitor: true,
    full: true,
    before: async (page) => {
      await wrongPassword(page, `shot-paused-${Date.now()}@example.test`, 5);
      await expect(page.getByText(/Try again in/)).toBeVisible();
    },
  },
  { name: "sign-up", path: "/sign-up", phone: true, visitor: true },
  {
    name: "sign-up-errors",
    path: "/sign-up",
    visitor: true,
    full: true,
    before: async (page) => {
      await page.getByLabel("Email", { exact: true }).fill("coach.jed@example");
      await page.getByLabel("Password", { exact: true }).fill("hunter22");
      await page.getByRole("button", { name: "Create account" }).click();
      await expect(page.getByText("Too short. Use at least 10 characters.")).toBeVisible();
    },
  },
  { name: "forgot-password", path: "/forgot-password", phone: true, visitor: true },
  { name: "forgot-password-expired", path: "/forgot-password?expired=1", visitor: true },
  {
    name: "check-email",
    path: "/forgot-password",
    phone: true,
    visitor: true,
    full: true,
    before: async (page) => {
      await page.getByLabel("Email", { exact: true }).fill("coach.jed@example.com");
      await page.getByRole("button", { name: "Send reset link" }).click();
      await expect(page.getByRole("heading", { name: "Check your email." })).toBeVisible();
    },
  },
  // Any token-shaped text shows the form: the server only checks the link when the new password is saved.
  { name: "reset-password", path: `/reset-password?token=${"A".repeat(43)}`, phone: true, visitor: true },
  { name: "confirm-email-failed", path: `/auth/verify?token=${"A".repeat(43)}`, visitor: true },
];

// Setup. The account in these pictures is the "Jed Sandler" made below; the teams on the boards are made up.
const pickSports = async (page: import("@playwright/test").Page, ...names: string[]) => {
  for (const name of names) await page.getByRole("button", { name, exact: true }).click();
};

SHOTS["phase-5"] = [
  {
    name: "setup-about",
    path: "/setup/about",
    full: true,
    before: async (page) => {
      await pickSports(page, "Football", "Basketball", "TV play-by-play");
    },
  },
  {
    name: "setup-about-error",
    path: "/setup/about",
    full: true,
    before: async (page) => {
      await page.getByRole("button", { name: "Continue" }).click();
      await expect(page.getByText("Pick at least one sport so we can set up your board.")).toBeVisible();
    },
  },
  {
    name: "setup-template-football",
    path: "/setup/about",
    before: async (page) => {
      await pickSports(page, "Football", "Basketball", "TV play-by-play");
      await page.getByRole("button", { name: "Continue" }).click();
      await expect(page.getByRole("heading", { name: "Pick your board." })).toBeVisible();
    },
  },
  {
    name: "setup-template-basketball",
    path: "/setup/template",
    before: async (page) => {
      await page.getByRole("tab", { name: "BASKETBALL" }).click();
      await page.getByRole("radio", { name: /B2/ }).click();
    },
  },
  { name: "setup-try", path: "/setup/try", before: async () => {} },
  { name: "setup-done", path: "/setup/done" },
];

// Home. The first picture is the account with nothing yet; the second gives it made-up teams and games, then reloads.
let seeded = false;
SHOTS["phase-6"] = [
  { name: "home-new", path: "/home", phone: true, full: true, before: async () => {} },
  {
    name: "home-returning",
    path: "/home",
    phone: true,
    full: true,
    before: async (page) => {
      if (!seeded) {
        seeded = true;
        await seedAccount(admin.userId, {
          teams: [
            { school: "Valley Ridge", color: "#1b2a4a", players: ["Castellano", "Whitford", "Abara"] },
            { school: "Harbor Prep", color: "#6e1a2b", players: ["Okonkwo", "Lindqvist", "Adeyemi-Walsh"], unsaid: ["Adeyemi-Walsh", "Lindqvist"] },
            { school: "Mesa Verde", sport: "basketball", color: "#1f5b3a", players: ["Villanueva", "Mbatha"] },
          ],
          drafts: [
            { inDays: 3, away: "Valley Ridge", home: "Harbor Prep" },
            { inDays: 7, home: "Mesa Verde", sport: "basketball" },
          ],
          games: [{ away: "Valley Ridge", home: "Mesa Verde", daysAgo: 4 }],
        });
      }
      await page.reload();
      await expect(page.getByRole("button", { name: "Start game" })).toBeVisible();
    },
  },
];

// Phase 7 (Teams). The first picture is the empty list; the rest share one set of made-up teams.
let teamIds: Record<string, string> | null = null;
const seedTeams = async (): Promise<Record<string, string>> => {
  teamIds ??= await seedAccount(admin.userId, {
    teams: [
      {
        school: "Valley Ridge",
        color: "#1b2a4a",
        players: ["Whitford", "Castellano", "Abara", "Delacroix", "Nakamura"],
        unsaid: ["Abara", "Nakamura"],
        stats: {
          Whitford: { pass_cmp: 142, pass_att: 221, pass_yds: 1884, pass_td: 17, pass_int: 4 },
          Castellano: { rush_att: 146, rush_yds: 943, rush_td: 11 },
          Abara: { rec: 38, rec_yds: 612, rec_td: 6 },
        },
        schedule: [
          { inDays: -21, opponent: "Lakeshore", score: [35, 14] },
          { inDays: -14, opponent: "Mesa Verde", score: [28, 24] },
          { inDays: -7, opponent: "Cedar Falls", score: [17, 21] },
          { inDays: 3, opponent: "Harbor Prep" },
          { inDays: 10, opponent: "North Bluff" },
        ],
      },
      { school: "Harbor Prep", color: "#6e1a2b", players: ["Okonkwo", "Lindqvist", "Adeyemi-Walsh"], unsaid: ["Lindqvist"] },
      { school: "Mesa Verde", sport: "basketball", color: "#1f5b3a", players: ["Villanueva", "Mbatha"] },
      { school: "Cedar Falls", players: [] },
    ],
    drafts: [{ inDays: 3, away: "Valley Ridge", home: "Harbor Prep" }],
    games: [{ away: "Valley Ridge", home: "Cedar Falls", daysAgo: 7 }],
  });
  return teamIds;
};
const teamTab = (tab: string) => async (page: import("@playwright/test").Page) => {
  const ids = await seedTeams();
  await page.goto(`/teams/${ids["Valley Ridge"]}${tab ? `?tab=${tab}` : ""}`);
  await expect(page.getByRole("heading", { name: "Valley Ridge", level: 1 })).toBeVisible();
};

SHOTS["phase-7"] = [
  { name: "teams-empty", path: "/teams", phone: true, full: true, before: async () => {} },
  {
    name: "teams-list",
    path: "/teams",
    phone: true,
    full: true,
    before: async (page) => {
      await seedTeams();
      await page.reload();
      await expect(page.getByRole("table", { name: "Your teams" })).toBeVisible();
    },
  },
  { name: "team-roster", path: "/teams", full: true, before: teamTab("") },
  { name: "team-stats", path: "/teams", full: true, before: teamTab("stats") },
  { name: "team-schedule", path: "/teams", full: true, before: teamTab("schedule") },
  { name: "team-games", path: "/teams", full: true, before: teamTab("games") },
  {
    name: "team-delete",
    path: "/teams",
    before: async (page) => {
      await teamTab("")(page);
      await page.getByRole("button", { name: "Delete team" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
    },
  },
];

// Phase 7b (the upload). The reading routes answer with made-up replies (e2e/uploadFakes.ts).
const csvFile = (name: string) => ({ name, mimeType: "text/csv", buffer: Buffer.from("No,Name\n10,Julien Moreau\n") });
const startUpload = async (page: import("@playwright/test").Page, files = [csvFile("HP_roster_2026.csv"), csvFile("HP_stats.csv"), csvFile("HP_schedule.csv")]) => {
  const consent = page.getByText(/I have the right to use this roster/);
  if (await consent.count()) await consent.click();
  await page.getByLabel("School", { exact: true }).fill("Harbor Prep");
  await page.getByLabel("Sport", { exact: true }).selectOption("football");
  await page.locator("#up-file").setInputFiles(files);
};
const readAll = async (page: import("@playwright/test").Page, replies: Parameters<typeof fakeReaders>[1] = { roster: ROSTER_READ, stats: STATS_READ, schedule: SCHEDULE_READ }) => {
  await fakeReaders(page, replies);
  await startUpload(page);
  await page.getByRole("button", { name: "Read 3 files" }).click();
  await expect(page.getByText(/^Harbor Prep · Football/)).toBeVisible();
};

SHOTS["phase-7b"] = [
  { name: "upload-drop", path: "/teams/new", full: true, before: async () => {} },
  { name: "upload-files", path: "/teams/new", full: true, before: async (page) => startUpload(page) },
  {
    name: "upload-err-toobig",
    path: "/teams/new",
    full: true,
    before: async (page) => {
      await startUpload(page, [csvFile("HP_roster_2026.csv"), { name: "HP_film_notes.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(21 * 1024 * 1024) }]);
      await page.getByRole("button", { name: "Read 2 files" }).click();
      await expect(page.getByText("HP_film_notes.pdf is 21 MB.")).toBeVisible();
    },
  },
  {
    name: "upload-reading",
    path: "/teams/new",
    before: async (page) => {
      await fakeReaders(page, { roster: ROSTER_READ, stats: STATS_READ, schedule: SCHEDULE_READ }, 60_000);
      await startUpload(page);
      await page.getByRole("button", { name: "Read 3 files" }).click();
      await expect(page.getByText("READING 3 FILES")).toBeVisible();
    },
  },
  { name: "upload-review", path: "/teams/new", before: async (page) => readAll(page) },
  {
    name: "upload-review-wrongteam",
    path: "/teams/new",
    before: async (page) =>
      readAll(page, {
        roster: ROSTER_READ,
        stats: statsRead("Mesa Verde Football", [
          { jersey: "3", last_name: "Villanueva", stats: { rush_yds: 900 } },
          { jersey: "4", last_name: "Mbatha", stats: { rush_yds: 300 } },
          { jersey: "8", last_name: "Okafor", stats: { rec: 22 } },
        ]),
        schedule: SCHEDULE_READ,
      }),
  },
  {
    name: "upload-saved",
    path: "/teams/new",
    before: async (page) => {
      await readAll(page);
      await page.getByRole("button", { name: /^Save team/ }).click();
      await expect(page.getByText("Team saved.")).toBeVisible();
    },
  },
];

const phase = process.env.SCREENSHOTS ?? "";
const missing = missingForPracticeCall();
test.skip(!SHOTS[phase], "Skipped: set SCREENSHOTS to a phase (see the top of this file) to take screenshots.");
test.skip(missing.length > 0, `Skipped: the dev server only starts with ${missing.join(", ")}.`);

let admin: TestAccount;

test.beforeAll(async () => {
  admin = await makeAccount({ admin: true, name: "Jed Sandler" });
});

test.afterAll(async () => {
  await admin?.remove();
});

for (const shot of SHOTS[phase] ?? []) {
  test(`screenshot: ${shot.name}`, async ({ page, context, baseURL }) => {
    const folder = `docs/screens/${phase}`;
    mkdirSync(folder, { recursive: true });
    if (!shot.visitor) await admin.signIn(context, baseURL!);
    // The website's sections rise in as they scroll into view. A picture of the whole page needs them all there.
    if (shot.visitor) await page.emulateMedia({ reducedMotion: "reduce" });

    const sizes = [{ width: 1440, height: 900, suffix: "1440" }, ...(shot.phone ? [{ width: 390, height: 844, suffix: "390" }] : [])];
    for (const size of sizes) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto(shot.path);
      await expect(page.locator(".sb").first()).toBeVisible();
      // The fonts are part of the look, so wait for them.
      await page.evaluate(() => document.fonts.ready);
      await shot.before?.(page);
      // Let a toast finish fading in and a delayed skeleton appear, so the picture is of the settled page.
      await page.waitForTimeout(500);
      // A page with something opened over it is taken as the window shows it; the rest in full.
      await page.screenshot({ path: `${folder}/${shot.name}-${size.suffix}.png`, fullPage: shot.full || !shot.before });
    }
  });
}
