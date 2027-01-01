import { expect, test } from "@playwright/test";
import pg from "pg";
import data from "../lib/practice/basketball.json";
import { compose } from "../lib/yourBoard/compose";
import { blocksOf } from "../lib/yourBoard/layout";
import { PRESETS } from "../lib/yourBoard/presets";
import { seedPractice } from "../scripts/seedPractice.mjs";
import { NO_DATABASE, hasDatabase, sideScroll, signIn, smallText, testEmail, openTile } from "./helpers";

// Upload your own board (Jed, Dec 7: several, each named; "StatCast should use team
// colors no matter what"), with the AI's answer stubbed: the file goes in, the
// preview draws it, notes redo it (Jed, Dec 28), Save board keeps it, and the
// game's board and its printed pages are that board. Every school and player is made up.

const ZONE = "America/Chicago";
test.use({ timezoneId: ZONE, viewport: { width: 1280, height: 800 } });

/** What the reader answers for the uploaded board: one of our own designs' looks. */
const FACTS = PRESETS.basketball[0].facts;
const LAYOUT = compose(FACTS)!;
/** The same board after a redo: another design. */
const REDONE = compose(PRESETS.basketball.find((design) => design.id === "bb2")!.facts)!;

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
        json: {
          code: "not_a_board",
          error: "That file didn't look like a board. Try a clearer photo of the whole page. If it's a roster or stats, add it to a team in Teams instead.",
        },
      }),
    );
    await page.locator("input[type=file]").setInputFiles({ name: "board.png", mimeType: "image/png", buffer: PNG });
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(
      "That file didn't look like a board. Try a clearer photo of the whole page. If it's a roster or stats, add it to a team in Teams instead.",
    );

    // A board: drawn blank, with no made-up team on it (Jed, Dec 29).
    await page.unroute("**/api/my-board/read");
    const sent: string[] = [];
    let answer: { status?: number; json: object } = { json: { facts: FACTS } };
    await page.route("**/api/my-board/read", (route) => {
      sent.push(route.request().postDataBuffer()?.toString("latin1") ?? "");
      return route.fulfill(answer);
    });
    await page.locator("input[type=file]").setInputFiles({ name: "board.png", mimeType: "image/png", buffer: PNG });
    await expect(page.getByRole("heading", { level: 1, name: "Here's your board" })).toBeVisible();
    expect(await sideScroll(page)).toBe(0);
    expect(await smallText(page)).toEqual([]);
    const drawn = page.locator("main [data-yb]");
    await expect(drawn.filter({ hasText: "Away team" }).first()).toBeVisible();
    await expect(page.getByText(/Harbor State|Ridgeline/)).toHaveCount(0);

    // Two saved teams fill it in, and Blank empties it again.
    const names = await page.getByRole("combobox", { name: "Away team" }).locator("option").allTextContents();
    expect(names).toHaveLength(3);
    await page.getByRole("combobox", { name: "Away team" }).selectOption({ index: 1 });
    await expect(page.getByText("Pick the other team to fill in the board.")).toBeVisible();
    await page.getByRole("combobox", { name: "Home team" }).selectOption({ index: 1 });
    await expect(page.getByText("Shown with your teams and their colors.")).toBeVisible();
    await expect(drawn.filter({ hasText: /pruitt/i }).first()).toBeVisible();
    await page.getByRole("combobox", { name: "Away team" }).selectOption({ label: "Blank" });
    await expect(drawn.filter({ hasText: "Away team" }).first()).toBeVisible();

    // Something typed about a box stays that box's note when the teams change.
    await page
      .getByRole("button", { name: /^Comment on Player/ })
      .first()
      .click();
    await page.keyboard.type("Bigger number");
    await page.getByRole("combobox", { name: "Away team" }).selectOption({ index: 1 });
    await expect(page.getByRole("list", { name: "Your notes" })).toContainText(/Player:.*Bigger number/);
    await page.getByRole("button", { name: "Remove note 1" }).click();
    await page.getByRole("combobox", { name: "Away team" }).selectOption({ label: "Blank" });

    // The box for a note is one line (Jed, Dec 29).
    expect((await page.getByLabel("The whole board").boundingBox())!.height).toBeLessThan(60);

    // A note on a player's box, and one on the whole board, then a redo that fails: the notes are kept.
    await page
      .getByRole("button", { name: /^Comment on Player:/ })
      .first()
      .click();
    await expect(page.getByText("Every player's box changes the same way.")).toBeVisible();
    await page.getByLabel(/^Player:/).fill("Points first");
    await page.getByRole("button", { name: "Add note" }).click();
    await page.getByLabel("Anything else?").fill("Three across");
    await page.keyboard.press("Enter");
    const notes = page.getByRole("list", { name: "Your notes" });
    await expect(notes.getByRole("listitem")).toHaveCount(2);
    answer = { status: 502, json: { error: "That didn't come through. Try again in a moment." } };
    await page.getByRole("button", { name: "Redo my board" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("That didn't come through. Try again in a moment.");
    await expect(notes.getByRole("listitem")).toHaveCount(2);

    // It works: the file goes again with the last answer and the notes, never a player's name.
    answer = { json: { layout: REDONE, notDone: ["The names can't be made bigger."] } };
    await page.getByRole("button", { name: "Redo my board" }).click();
    await expect(page.getByText("This is the board with your changes.")).toBeVisible();
    await expect(page.getByText("The names can't be made bigger.")).toBeVisible();
    const redo = sent.at(-1)!;
    expect(redo).toContain('name="file"');
    expect(redo).toMatch(/"box":\d+,"about":"A player's box \([^)]*\)","text":"Points first"/);
    expect(redo).toContain('"box":null,"about":null,"text":"Three across"');

    // Undone: the board as it was read, which is the one that's saved.
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);

    // Named and saved, it's in Your boards, and its sport's games open with it.
    await expect(page.getByLabel("Name this board")).toHaveValue("Basketball board");
    await page.getByLabel("Name this board").fill("Playoff boxes");
    await page.getByRole("button", { name: "Save board" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Your boards" })).toBeVisible();
    await expect(page.getByText("Your basketball games open with this")).toBeVisible();
    const saved = () =>
      query<{ id: string; name: string; spec: typeof LAYOUT; layouts: Record<string, string> }>(
        "select t.id, t.name, t.spec, u.board_layouts as layouts from board_templates t join users u on u.id = t.owner_id where u.id = $1 order by t.created_at",
        [id],
      );
    const [first] = await saved();
    expect(first).toMatchObject({ name: "Playoff boxes", spec: LAYOUT, layouts: { basketball: `mine:${first.id}` } });

    // It can be changed after it's saved (Jed, Dec 29): the same board, redone with no file.
    await page.getByRole("button", { name: "Edit Playoff boxes" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Edit your board" })).toBeVisible();
    await expect(page.getByLabel("Name this board")).toHaveValue("Playoff boxes");
    await page.getByLabel("The whole board").fill("Like the other one");
    await page.getByRole("button", { name: "Add note" }).click();
    await page.getByRole("button", { name: "Redo my board" }).click();
    await expect(page.getByText("This is the board with your changes.")).toBeVisible();
    expect(sent.at(-1)).not.toContain('name="file"');
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Your boards" })).toBeVisible();
    expect(await saved()).toMatchObject([{ id: first.id, name: "Playoff boxes", spec: REDONE, layouts: { basketball: `mine:${first.id}` } }]);

    // Moved, taken off, added and swapped right on the board, with nothing sent anywhere (Jed, Dec 29: "Edit board doesn't
    // really work and it needs to"), and what's saved is what's on the screen.
    await page.unroute("**/api/my-board/read");
    await page.getByRole("button", { name: "Edit Playoff boxes" }).click();
    const boxes = page.locator("main [data-yb]");
    const order = async () => (await saved())[0].spec;
    await page
      .getByRole("button", { name: /^Comment on Away team storylines/ })
      .first()
      .click();
    const controls = page.getByRole("group", { name: /^Change Away team storylines/ });
    await controls.getByRole("button", { name: /^Move/ }).first().click();
    await expect(controls).toBeVisible();
    await page.getByRole("button", { name: "Undo" }).click();
    await page.getByRole("button", { name: "Comment on Matchup" }).click();
    await page.getByRole("group", { name: "Change Matchup" }).getByRole("button", { name: "Remove" }).click();
    await expect(boxes.filter({ hasText: "Matchup" })).toHaveCount(0);
    await page.getByRole("button", { name: "Swap the teams" }).click();
    await expect(page.locator("main [data-is=team]").first()).toContainText("Home team");
    await page.getByRole("combobox", { name: "Add a box" }).selectOption({ label: "Leaders" });
    await expect(boxes.filter({ hasText: "Leaders" }).first()).toBeVisible();
    // The next two games are in the name bars, so they aren't offered as a box (Jed, Dec 30).
    for (const bar of await page.locator("main [data-is=team]").all())
      await expect(bar).toContainText(/Next: (at )?Opponent \d+\/\d+, then (at )?Opponent \d+\/\d+/);
    await expect(page.getByRole("combobox", { name: "Add a box" }).locator("option", { hasText: "Next two games" })).toHaveCount(0);
    expect(await smallText(page)).toEqual([]);
    expect(await sideScroll(page)).toBe(0);
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Your boards" })).toBeVisible();
    const kept = blocksOf((await order()).page);
    expect(kept.some((block) => block.is === "matchup")).toBe(false);
    expect(kept.find((block) => block.is === "team")).toMatchObject({ of: "b" });
    expect(kept.some((block) => block.is === "facts" && block.shows.includes("leaders"))).toBe(true);
    // Opened again, it's still the board they made.
    await page.getByRole("button", { name: "Edit Playoff boxes" }).click();
    await expect(page.locator("main [data-is=team]").first()).toContainText("Home team");
    await expect(boxes.filter({ hasText: "Matchup" })).toHaveCount(0);
    await page.getByRole("button", { name: "Cancel" }).click();
    await page.route("**/api/my-board/read", (route) => route.fulfill({ json: { facts: FACTS } }));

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
    // Deleted in another tab, then renamed here: it says the board is gone, never that the name is wrong.
    const other = await page.context().newPage();
    await other.goto("/my-board");
    await other.getByRole("button", { name: "Delete Second" }).click();
    await other.getByRole("button", { name: "Delete board" }).click();
    await expect(other.getByRole("heading", { name: "Second" })).toHaveCount(0);
    await other.close();
    await page.getByRole("button", { name: "Rename Second" }).click();
    await page.getByLabel("Name", { exact: true }).fill("Third");
    await page.getByRole("button", { name: "Save name" }).click();
    await expect(page.getByText("That board isn't in your account anymore. Reload the page.")).toBeVisible();
    await page.goto("/my-board");
    await expect(page.getByRole("heading", { name: "Girls hoops" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Second" })).toHaveCount(0);
    expect((await saved()).map((board) => board.name)).toEqual(["Girls hoops"]);
    expect(await sideScroll(page)).toBe(0);

    // The game's board is yours now: no picker, the uploaded layout, and the … menu lists it.
    await page.goto(`/games/${gameId}/test-board`);
    await expect(page.getByRole("button", { name: "Done testing" })).toBeVisible();
    await expect(page.locator("[data-live-board] [data-yb]").first()).toBeVisible();
    await openTile(page, "Jaylen Pruitt");
    await page.getByRole("button", { name: /^More/ }).click();
    await expect(page.getByRole("menuitemradio", { name: "Girls hoops" })).toHaveAttribute("aria-checked", "true");

    // It prints as itself, a page a team, with nothing cut off the paper.
    await page.goto(`/games/${gameId}/print`);
    await expect(page.getByRole("button", { name: /Girls hoops/ })).toHaveAttribute("aria-pressed", "true");
    const sheets = page.locator("[data-print-pages] [data-sheet]");
    // Paper has no buttons to press.
    await expect(sheets.first()).toBeVisible();
    await expect(sheets.getByRole("button", { name: "Schedule" })).toHaveCount(0);
    await expect(sheets.first().locator("[data-yb]").first()).toBeVisible();
    await expect(sheets.first()).toContainText(/pruitt/i);
  });

  test("a board saved the old way opens on the comments screen, as it is, and never asks for its file", async ({ page }) => {
    test.setTimeout(120_000);
    const email = await signIn(page, testEmail("my-old-board"));
    const [{ id }] = await query<{ id: string }>("select id from users where email = $1", [email]);
    const old = (more: object) => ({
      sport: "basketball",
      stats: ["PPG", "RPG"],
      columns: 3,
      order: "number",
      units: false,
      notes: "small",
      lines: "heavy",
      corners: "square",
      type: "condensed",
      density: "tight",
      ...more,
    });
    const fonts = { title: "arial", number: "impact", name: "arial", notes: "arial", stories: "arial" };
    const cells = [
      { kind: "number", width: 8 },
      { kind: "name", width: 30 },
      { kind: "stats", width: 24 },
    ];
    const sheet = old({ order: "roster", sheet: { rows: true, cells, blanks: [], stories: "bottom", sounds: false, fill: true, fonts } });
    for (const [name, spec] of [
      ["Boxes", old({})],
      ["Sheet", sheet],
      ["Uploaded last night", LAYOUT],
    ])
      await query("insert into board_templates (owner_id, sport, spec, name) values ($1, 'basketball', $2, $3)", [id, JSON.stringify(spec), name as string]);
    let sent = "";
    await page.route("**/api/my-board/read", (route) => {
      sent = route.request().postDataBuffer()?.toString("latin1") ?? "";
      return route.fulfill({ json: { layout: REDONE, notDone: [] } });
    });
    await page.goto("/my-board");
    for (const name of ["Boxes", "Sheet", "Uploaded last night"]) {
      await page.getByRole("button", { name: `Edit ${name}` }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Edit your board" })).toBeVisible();
      await expect(page.locator("input[type=file]")).toHaveCount(0);
      expect(await sideScroll(page)).toBe(0);
      await page
        .getByRole("button", { name: /^Comment on Player:/ })
        .first()
        .click();
      await expect(page.getByText("Every player's box changes the same way.")).toBeVisible();
      if (name === "Sheet") await expect(page.getByRole("button", { name: /^Comment on Away team storylines/ })).toBeVisible();
      // The note's Cancel, then the page's; the last one stays open.
      await page.getByRole("button", { name: "Cancel" }).last().click();
      if (name !== "Uploaded last night") await page.getByRole("button", { name: "Cancel" }).click();
    }
    const spec = async (name: string) =>
      (await query<{ spec: object }>("select spec from board_templates where owner_id = $1 and name = $2", [id, name]))[0]?.spec;

    // Only its name changed: the board itself is left as it was.
    await page.getByLabel("Name this board").fill("Last night");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Your boards" })).toBeVisible();
    expect(await spec("Last night")).toEqual(LAYOUT);

    // A comment on an old one, redone from the board and saved over it.
    await page.getByRole("button", { name: "Edit Boxes" }).click();
    await page
      .getByRole("button", { name: /^Comment on Player:/ })
      .first()
      .click();
    await page.keyboard.type("Points first");
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "Redo my board" }).click();
    await expect(page.getByText("This is the board with your changes.")).toBeVisible();
    expect(sent).not.toContain('name="file"');
    expect(sent).toMatch(/"about":"A player's box/);
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Your boards" })).toBeVisible();
    expect(await spec("Boxes")).toEqual(REDONE);
  });

  test("a changed board is never dropped without asking, and Undo keeps the notes on other boxes", async ({ page }) => {
    test.setTimeout(120_000);
    await signIn(page, testEmail("my-leave"));
    const asked: string[] = [];
    let leave = false;
    page.on("dialog", (dialog) => {
      asked.push(dialog.message());
      return leave ? dialog.accept() : dialog.dismiss();
    });
    await page.goto("/my-board?upload=1");
    const use = page.getByRole("button", { name: /^Use this design: / }).first();
    await use.click();
    const heading = page.getByRole("heading", { level: 1, name: "Here's your board" });
    // Nothing changed yet, so there's nothing to lose.
    await page.getByRole("button", { name: "Start over" }).click();
    await expect(use).toBeVisible();
    expect(asked).toEqual([]);

    // A note on a box, then another box taken off and put back: the note is still on its box.
    await use.click();
    await page
      .getByRole("button", { name: /^Comment on Player/ })
      .first()
      .click();
    await page.keyboard.type("Bigger number");
    await page.getByRole("button", { name: "Add note" }).click();
    await page.getByRole("button", { name: "Comment on Matchup" }).click();
    await page.getByRole("group", { name: "Change Matchup" }).getByRole("button", { name: "Remove" }).click();
    await page.getByLabel("Anything else?").fill("Three across");
    await page.getByRole("button", { name: "Add note" }).click();
    await page.getByRole("button", { name: "Undo" }).click();
    const notes = page.getByRole("list", { name: "Your notes" }).getByRole("listitem");
    await expect(notes).toHaveText([/Player:.*Bigger number/, /The whole board.*Three across/]);

    await page.getByRole("button", { name: "Start over" }).click();
    await expect(heading).toBeVisible();
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Teams" }).click();
    await expect(heading).toBeVisible();
    await expect.poll(() => asked).toEqual(Array(2).fill("This board isn't saved. Leave without saving?"));

    // Notes that were never used are asked about too. Saved, there's nothing left to ask.
    await page.getByRole("button", { name: "Save board" }).click();
    await expect.poll(() => asked.splice(2)).toEqual([expect.stringContaining("Your notes haven't changed the board yet")]);
    await expect(heading).toBeVisible();
    await page.getByRole("button", { name: "Remove note 2" }).click();
    await page.getByRole("button", { name: "Remove note 1" }).click();
    await page.getByRole("button", { name: "Save board" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Your boards" })).toBeVisible();
    await page.getByRole("button", { name: /^Edit / }).click();
    await page.getByLabel("Name this board").fill("Another name");
    leave = true;
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Your boards" })).toBeVisible();
    expect(asked).toHaveLength(3);
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Teams" }).click();
    await expect(page).toHaveURL(/\/teams$/);
    expect(asked).toHaveLength(3);
  });

  test("with no old board, one of our designs starts it", async ({ page }) => {
    test.setTimeout(120_000);
    const email = await signIn(page, testEmail("my-design"));
    await page.goto("/my-board?upload=1");
    await expect(page.getByRole("heading", { name: "Or start from one of our designs" })).toBeVisible();
    await page
      .getByRole("tab", { name: "Volleyball" })
      .or(page.getByRole("button", { name: "Volleyball" }))
      .click();
    const design = PRESETS.volleyball[0];
    await page.getByRole("button", { name: `Use this design: ${design.name}` }).click();
    await expect(page.getByLabel("Name this board")).toHaveValue("Volleyball board");
    await page.getByRole("button", { name: "Save board" }).click();
    await expect(page.getByText("Your volleyball games open with this")).toBeVisible();
    const [{ spec }] = await query<{ spec: object }>("select t.spec from board_templates t join users u on u.id = t.owner_id where u.email = $1", [email]);
    expect(spec).toEqual(compose(design.facts));
  });
});
