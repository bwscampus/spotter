import { expect, test } from "@playwright/test";
import pg from "pg";
import data from "../lib/practice/basketball.json";
import { seedPractice } from "../scripts/seedPractice.mjs";
import { NO_DATABASE, hasDatabase, sideScroll, signIn, smallText, testEmail } from "./helpers";

// Upload your own board (Jed, Dec 6: one each, free; "StatCast should use team
// colors no matter what"), with the AI's answer stubbed: the file goes in, the
// preview shows what it copied, Use this board saves it, and the game's board
// opens as your board. Every school and player is made up.

const ZONE = "America/Chicago";
test.use({ timezoneId: ZONE, viewport: { width: 1280, height: 800 } });

const TEMPLATE = {
  sport: "basketball",
  stats: ["PPG", "RPG", "APG"],
  columns: 3,
  order: "number",
  units: false,
  notes: "small",
  lines: "heavy",
  corners: "square",
  type: "condensed",
  density: "tight",
};

/** A tiny PNG: the page sends it, the stub answers. */
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

async function query<T>(sql: string, params: unknown[]): Promise<T[]> {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    return (await db.query(sql, params)).rows as T[];
  } finally {
    await db.end();
  }
}

test.describe("Upload your own board", () => {
  test.skip(!hasDatabase(), NO_DATABASE);

  test("reads a board, shows what it copied, saves it, and the game opens with it", async ({ page }) => {
    test.setTimeout(120_000);
    const email = await signIn(page, testEmail("my-board"));
    const [{ id }] = await query<{ id: string }>("select id from users where email = $1", [email]);
    const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await db.connect();
    const { gameId } = await seedPractice(db, id, data, { timeZone: ZONE }).finally(() => db.end());

    // Profile's spot opens the upload page.
    await page.goto("/home");
    await page.getByRole("banner").getByRole("button", { name: "Your account" }).click();
    const profile = page.getByRole("dialog", { name: "Your profile" });
    await profile.getByRole("button", { name: "Personalization" }).click();
    await expect(profile.getByRole("link", { name: "Upload your own board" })).toHaveAttribute("href", "/my-board");
    await page.goto("/my-board");
    await expect(page.getByRole("heading", { level: 1, name: "Upload your old board" })).toBeVisible();
    await expect(page.getByText("Your file is read to learn the layout, then deleted.")).toBeVisible();

    // A file that isn't a board says so.
    await page.route("**/api/my-board/read", (route) =>
      route.fulfill({
        status: 422,
        json: { code: "not_a_board", error: "That file didn't look like a board. Try a clearer photo of the whole page, or a PDF." },
      }),
    );
    await page.locator("input[type=file]").setInputFiles({ name: "board.png", mimeType: "image/png", buffer: PNG });
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("That file didn't look like a board. Try a clearer photo of the whole page, or a PDF.");

    // A board: the preview with the practice teams, and what it copied.
    await page.unroute("**/api/my-board/read");
    await page.route("**/api/my-board/read", (route) => route.fulfill({ json: { template: TEMPLATE } }));
    await page.locator("input[type=file]").setInputFiles({ name: "board.png", mimeType: "image/png", buffer: PNG });
    await expect(page.getByRole("heading", { level: 1, name: "Here's your board" })).toBeVisible();
    await expect(page.getByText("Stats: PPG, RPG, APG")).toBeVisible();
    await expect(page.getByText("Colors: each team's own")).toBeVisible();
    expect(await sideScroll(page)).toBe(0);
    expect(await smallText(page)).toEqual([]);

    await page.getByRole("button", { name: "Use this board" }).click();
    await expect(page.getByRole("status")).toHaveText("Saved. Your basketball games open with this board.");
    const [saved] = await query<{ spec: typeof TEMPLATE; layouts: Record<string, string> }>(
      "select t.spec, u.board_layouts as layouts from board_templates t join users u on u.id = t.owner_id where u.id = $1",
      [id],
    );
    expect(saved.spec).toEqual(TEMPLATE);
    expect(saved.layouts.basketball).toBe("mine");

    // The game's board is yours now: no picker, the copied stats on each player, and the … menu lists it.
    await page.goto(`/games/${gameId}/test-board`);
    await expect(page.getByRole("button", { name: "Done testing" })).toBeVisible();
    await expect(page.locator("[data-live-board]").getByText("PPG", { exact: true }).first()).toBeVisible();
    await page.getByRole("button", { name: "Open Jaylen Pruitt" }).click();
    await expect(page.getByRole("article", { name: "Jaylen Pruitt, open" })).toBeVisible();
  });
});
