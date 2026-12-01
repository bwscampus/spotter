import { expect, test, type Page } from "@playwright/test";
import { missingForPracticeCall } from "../playwright.config";
import { makeAccount, seedAccount, type TestAccount } from "./session";
import { fakeReaders, ROSTER_READ, SCHEDULE_READ, STATS_READ, statsRead } from "./uploadFakes";

// =============================================================================
// Adding and updating a team (build phase 7b, design: T-Upload), in a real
// browser: drop files, read, review with its checks, save, and the team page
// after. The three reading routes call the paid AI reader, so here they answer
// with made-up replies (page.route); saving is real. Made-up teams only.
// =============================================================================

const missing = missingForPracticeCall();
test.skip(missing.length > 0, `Skipped: the dev server only starts with ${missing.join(", ")}.`);

const accounts: TestAccount[] = [];
async function account(page: Page, baseURL: string): Promise<TestAccount> {
  const made = await makeAccount({ name: "Dana Ortiz" });
  accounts.push(made);
  await made.signIn(page.context(), baseURL);
  return made;
}
test.afterAll(async () => {
  for (const made of accounts) await made.remove();
});

const csv = (name: string) => ({ name, mimeType: "text/csv", buffer: Buffer.from("No,Name\n10,Julien Moreau\n") });

test("a new team: three files read, the checks answered, a pronunciation and a starter, saved", async ({ page, baseURL }) => {
  await account(page, baseURL!);
  await fakeReaders(page, { roster: ROSTER_READ, stats: STATS_READ, schedule: SCHEDULE_READ });
  await page.goto("/teams/new");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Add a team");
  await expect(page.getByRole("listitem").filter({ hasText: "Drop" })).toHaveAttribute("aria-current", "step");

  // Read needs the school first.
  await page.getByText(/I have the right to use this roster/).click();
  await page.locator("#up-file").setInputFiles([csv("HP_roster_2026.csv"), csv("HP_stats.csv"), csv("HP_schedule.csv")]);
  await expect(page.getByRole("button", { name: "Read 3 files" })).toBeVisible();
  // Each file's kind is guessed from its name, and can be changed.
  await expect(page.getByLabel("What HP_stats.csv is")).toHaveValue("stats");
  await expect(page.getByLabel("What HP_schedule.csv is")).toHaveValue("schedule");
  await page.getByRole("button", { name: "Read 3 files" }).click();
  await expect(page.getByText("Add the school's name.")).toBeVisible();
  await expect(page.getByText("Pick a sport.")).toBeVisible();
  await page.getByLabel("School", { exact: true }).fill("Harbor Prep");
  await page.getByLabel("Sport", { exact: true }).selectOption("football");
  await page.getByRole("button", { name: "Read 3 files" }).click();

  // Review: the table and the checks.
  await expect(page.getByText("Harbor Prep · Football · 8 players")).toBeVisible();
  const checks = page.getByRole("complementary", { name: "Things to check" });
  await expect(checks).toContainText("5 THINGS TO CHECK");
  // The sheet's #21 Lee could be either #21: the panel asks which.
  await expect(checks).toContainText("#21 Lee in the stats could be Marcus Lee or Andre Lee.");
  await expect(checks).toContainText("#? Ferriera is in the stats but not on the roster.");
  await expect(checks).toContainText("Two players wear #21: Marcus Lee and Andre Lee.");
  await expect(checks).toContainText("1 name may be misread: #9 Adeyemi-Walsh.");
  // "0" and "00" stay two players.
  await expect(page.getByLabel("Number for Jaylen Cross")).toHaveValue("0");
  await expect(page.getByLabel("Number for Devin Cross")).toHaveValue("00");

  await page.getByRole("button", { name: "Fix: #? Ferriera is in the stats but not on the roster." }).click();
  await page.getByRole("button", { name: "Match to #44 Diego Ferreira" }).click();
  await expect(checks).toContainText("✓ Matched to #44 Diego Ferreira");
  await page.getByRole("button", { name: "Fix: Two players wear #21: Marcus Lee and Andre Lee." }).click();
  await page.getByRole("button", { name: "Keep both on #21" }).click();
  await page.getByRole("button", { name: "Fix: #21 Lee in the stats could be Marcus Lee or Andre Lee." }).click();
  await page.getByRole("button", { name: "Match to #21 Marcus Lee" }).click();
  await expect(checks).toContainText("✓ Matched to #21 Marcus Lee");
  await expect(page.getByRole("button", { name: /^Save team \(2 unchecked\)$/ })).toBeVisible();

  await page.getByLabel("Pronunciation for Diego Ferreira").fill("feh-RAY-rah");
  await page.getByLabel("Starter: Julien Moreau").check();
  // Saving with checks still open is allowed.
  await page.getByRole("button", { name: /^Save team/ }).click();

  const saved = page.getByRole("status").filter({ hasText: "Team saved." });
  // The band is drawn in capitals; its words are the team's.
  await expect(saved).toContainText("Harbor Prep · Football");
  // With stats: Moreau, both Crosses, Ferreira (matched) and Marcus Lee (picked).
  await expect(saved.locator("dd")).toHaveText(["8", "5", "2", "2"]);
  await expect(saved).toContainText("6 players still need a pronunciation.");
  await expect(saved).toContainText("The 3 files you uploaded are deleted.");

  await saved.getByRole("link", { name: "View team" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harbor Prep");
  await expect(page.getByLabel("Pronunciation for #44 Diego Ferreira")).toHaveValue("feh-RAY-rah");
  await page.getByRole("link", { name: "SCHEDULE", exact: true }).click();
  await expect(page.getByRole("table", { name: "Schedule and results" })).toContainText("Lakeshore");
});

test("a file over 20 MB is refused before anything is sent, and can be removed", async ({ page, baseURL }) => {
  await account(page, baseURL!);
  let sent = 0;
  await page.route("**/api/*/extract", async (route) => {
    sent += 1;
    await route.abort();
  });
  await page.goto("/teams/new");
  await page.getByText(/I have the right to use this roster/).click();
  await page.getByLabel("School", { exact: true }).fill("Harbor Prep");
  await page.getByLabel("Sport", { exact: true }).selectOption("football");
  await page.locator("#up-file").setInputFiles([{ name: "HP_film_notes.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(21 * 1024 * 1024) }]);
  await page.getByRole("button", { name: "Read 1 file" }).click();
  const alert = page.getByRole("alert").filter({ hasText: "HP_film_notes.pdf is 21 MB." });
  await expect(alert).toContainText("The limit is 20 MB per file.");
  await alert.getByRole("button", { name: "Remove file" }).click();
  await expect(alert).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Read files" })).toBeVisible();
  expect(sent).toBe(0);
});

test("a file the reader can't read goes back to the files with the reader's reason", async ({ page, baseURL }) => {
  await account(page, baseURL!);
  await fakeReaders(page, {});
  await page.goto("/teams/new");
  await page.getByText(/I have the right to use this roster/).click();
  await page.getByLabel("School", { exact: true }).fill("Harbor Prep");
  await page.getByLabel("Sport", { exact: true }).selectOption("football");
  await page.locator("#up-file").setInputFiles([csv("HP_roster.csv")]);
  await page.getByRole("button", { name: "Read 1 file" }).click();
  const alert = page.getByRole("alert").filter({ hasText: "We couldn't read HP_roster.csv." });
  await expect(alert).toContainText("No players were found in this file.");
  // Replace file: the new file takes the old one's place.
  const chooser = page.waitForEvent("filechooser");
  await alert.getByRole("button", { name: "Replace file" }).click();
  await (await chooser).setFiles([csv("HP_roster_v2.csv")]);
  await expect(alert).toHaveCount(0);
  await expect(page.getByText("HP_roster_v2.csv")).toBeVisible();
  await expect(page.getByText("HP_roster.csv", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Read 1 file" })).toBeVisible();
});

test("Back to files keeps what was typed, and Add the other team starts over", async ({ page, baseURL }) => {
  await account(page, baseURL!);
  await fakeReaders(page, { roster: ROSTER_READ, stats: STATS_READ });
  await page.goto("/teams/new");
  await page.getByText(/I have the right to use this roster/).click();
  await page.getByLabel("School", { exact: true }).fill("Harbor Prep");
  await page.getByLabel("Sport", { exact: true }).selectOption("football");
  await page.locator("#up-file").setInputFiles([csv("HP_roster_2026.csv"), csv("HP_stats.csv")]);
  await page.getByRole("button", { name: "Read 2 files" }).click();
  await page.getByLabel("Pronunciation for Owen Brandt").fill("BRANT");
  await page.getByLabel("Starter: Owen Brandt").check();

  await page.getByRole("button", { name: "Back to files" }).click();
  await page.getByRole("button", { name: "Read 2 files" }).click();
  await expect(page.getByLabel("Pronunciation for Owen Brandt")).toHaveValue("BRANT");
  await expect(page.getByLabel("Starter: Owen Brandt")).toBeChecked();

  await page.getByRole("button", { name: /^Save team/ }).click();
  await expect(page.getByText("Team saved.")).toBeVisible();
  await page.getByRole("button", { name: "Add the other team" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Add a team");
  await expect(page.getByLabel("School", { exact: true })).toHaveValue("");
  await expect(page.getByRole("listitem").filter({ hasText: "Drop" })).toHaveAttribute("aria-current", "step");
});

test("updating a team: a stats sheet alone, another team's sheet held back until it's removed", async ({ page, baseURL }) => {
  const made = await account(page, baseURL!);
  const ids = await seedAccount(made.userId, { teams: [{ school: "Valley Ridge", color: "#1b2a4a", players: ["Whitford", "Castellano"] }] });
  await fakeReaders(page, {
    stats: statsRead("Mesa Verde Football", [
      { jersey: "3", last_name: "Villanueva", stats: { rush_yds: 900 } },
      { jersey: "4", last_name: "Mbatha", stats: { rush_yds: 300 } },
    ]),
  });
  await page.goto(`/teams/${ids["Valley Ridge"]}/upload`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Update Valley Ridge");
  await expect(page.getByLabel("School", { exact: true })).toHaveValue("Valley Ridge");
  await page.getByText(/I have the right to use this roster/).click();
  await page.locator("#up-file").setInputFiles([csv("MV_stats.csv")]);
  await page.getByRole("button", { name: "Read 1 file" }).click();

  // The saved players are the table; the sheet is someone else's, and nothing from it is used yet.
  await expect(page.getByText("Valley Ridge · Football · 2 players")).toBeVisible();
  const wrong = page.getByRole("alert").filter({ hasText: "MV_stats.csv looks like Mesa Verde Football, not Valley Ridge." });
  await expect(wrong).toContainText("2 of its 2 names aren't on this roster. Nothing from it is in the table yet.");
  await wrong.getByRole("button", { name: "Remove that file" }).click();
  await expect(wrong).toHaveCount(0);
  await page.getByRole("button", { name: /^Save team/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "Team saved." }).locator("dd")).toHaveText(["2", "0", "2", "0"]);
});
