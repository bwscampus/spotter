import { expect, test } from "@playwright/test";
import pg from "pg";
import data from "../lib/practice/basketball.json";
import { seedPractice } from "../scripts/seedPractice.mjs";
import { NO_DATABASE, hasDatabase, sideScroll, signIn, smallText, testEmail } from "./helpers";

// Upload your own board (Jed, Dec 7: several, each named; "StatCast should use team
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
    await page.goto("/teams");
    await page.getByRole("banner").getByRole("button", { name: "Your account" }).click();
    const profile = page.getByRole("dialog", { name: "Your profile" });
    await profile.getByRole("button", { name: "Personalization" }).click();
    await profile.getByRole("link", { name: "Upload your own board" }).click();
    await expect(page).toHaveURL(/\/my-board\?upload=1$/);
    // The window closes, or it would cover the page it opened (Jed, Dec 7: "every button should lead to what it says").
    await expect(profile).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1, name: "Upload your old board" })).toBeVisible();
    await expect(page.getByText("Your file is read to learn the layout, then deleted.")).toBeVisible();

    // Anywhere in the box opens the file picker, not just its button (Jed, Dec 7), and once.
    let pickers = 0;
    page.on("filechooser", () => pickers++);
    await page.getByText("Drop a photo or PDF of your board").click();
    await expect.poll(() => pickers).toBe(1);
    await page.getByRole("button", { name: "Choose a file" }).click();
    await expect.poll(() => pickers).toBe(2);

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

    // Named and saved, it's in Your boards, and its sport's games open with it.
    await expect(page.getByLabel("Name this board")).toHaveValue("Basketball board");
    await page.getByLabel("Name this board").fill("Playoff boxes");
    await page.getByRole("button", { name: "Save board" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Your boards" })).toBeVisible();
    await expect(page.getByText("Your basketball games open with this")).toBeVisible();
    const saved = () =>
      query<{ id: string; name: string; spec: typeof TEMPLATE; layouts: Record<string, string> }>(
        "select t.id, t.name, t.spec, u.board_layouts as layouts from board_templates t join users u on u.id = t.owner_id where u.id = $1 order by t.created_at",
        [id],
      );
    const [first] = await saved();
    expect(first).toMatchObject({ name: "Playoff boxes", spec: TEMPLATE, layouts: { basketball: `mine:${first.id}` } });

    // A second one, then back to the first; renamed; the second deleted.
    await page.getByRole("button", { name: "Upload a board" }).click();
    await page.locator("input[type=file]").setInputFiles({ name: "board.png", mimeType: "image/png", buffer: PNG });
    await page.getByLabel("Name this board").fill("Second");
    await page.getByRole("button", { name: "Save board" }).click();
    await page.getByRole("button", { name: "Use this board: Playoff boxes" }).click();
    await expect.poll(async () => (await saved())[0].layouts.basketball).toBe(`mine:${first.id}`);
    await page.getByRole("button", { name: "Rename Playoff boxes" }).click();
    await page.getByLabel("Name", { exact: true }).fill("Girls hoops");
    await page.getByRole("button", { name: "Save name" }).click();
    await expect(page.getByRole("heading", { name: "Girls hoops" })).toBeVisible();
    await page.getByRole("button", { name: "Delete Second" }).click();
    await page.getByRole("button", { name: "Delete board" }).click();
    await expect(page.getByRole("heading", { name: "Second" })).toHaveCount(0);
    expect((await saved()).map((board) => board.name)).toEqual(["Girls hoops"]);
    expect(await sideScroll(page)).toBe(0);

    // The game's board is yours now: no picker, the copied stats on each player, and the … menu lists it.
    await page.goto(`/games/${gameId}/test-board`);
    await expect(page.getByRole("button", { name: "Done testing" })).toBeVisible();
    await expect(page.locator("[data-live-board]").getByText("PPG", { exact: true }).first()).toBeVisible();
    await page.getByRole("button", { name: "Open Jaylen Pruitt" }).click();
    await expect(page.getByRole("article", { name: "Jaylen Pruitt, open" })).toBeVisible();
    await page.getByRole("button", { name: /^More/ }).click();
    await expect(page.getByRole("menuitemradio", { name: "Girls hoops" })).toHaveAttribute("aria-checked", "true");
  });
});
