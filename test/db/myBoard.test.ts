import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { finishPractice, welcomeStepOf } from "@/lib/server/onboarding";
import { MAX_BOARDS, type BoardTemplate } from "@/lib/live/template";
import { cleanFacts, compose } from "@/lib/yourBoard/compose";
import { ALL_PRESETS } from "@/lib/yourBoard/presets";
import { previewTeams, saveBoardLayout } from "@/lib/server/repo/live";
import { deleteBoard, listBoards, renameBoard, saveBoard, saveBoardFacts, updateBoard, openWithBoard as openWith } from "@/lib/server/repo/templates";

// Migrations 0056 and 0057 against a real Postgres: your own boards (Jed, Dec
// 7: several, each with a name), owner first; and the practice step, which accounts that already
// have a first roster never see. A throwaway database is made from every
// migration and dropped afterwards; two accounts are made just before 0056.

const ownerUrl = process.env.MIGRATION_DATABASE_URL;
if (!ownerUrl) throw new Error("Set MIGRATION_DATABASE_URL to the owner of a migrated database (CI's db job does).");

const DIR = new URL("../../db/migrations/", import.meta.url);
const FILES = readdirSync(DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort();
const name = `spotter_myboard_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
let admin: pg.Client;
let db: pg.Client;
let before0056: { withTeam: string; fresh: string };

const LOOK: BoardTemplate = {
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
};

async function newUser(label: string): Promise<string> {
  const {
    rows: [{ id }],
  } = await db.query("insert into users (email, approved) values ($1, true) returning id", [`${label}-${randomUUID().slice(0, 8)}@example.com`]);
  return id;
}

const layouts = async (id: string) =>
  (await db.query<{ board_layouts: Record<string, string> }>("select board_layouts from users where id = $1", [id])).rows[0].board_layouts;

beforeAll(async () => {
  admin = new pg.Client({ connectionString: ownerUrl });
  await admin.connect();
  await admin.query(`create database ${name}`);
  const url = new URL(ownerUrl);
  url.pathname = `/${name}`;
  db = new pg.Client({ connectionString: url.toString() });
  await db.connect();
  for (const file of FILES) {
    if (file.startsWith("0056_")) {
      before0056 = { withTeam: await newUser("has-team"), fresh: await newUser("no-team") };
      await db.query("update users set onboarded_at = now(), how_heard_at = now(), first_roster_at = '2026-11-30T12:00:00Z' where id = $1", [
        before0056.withTeam,
      ]);
      await db.query("update users set onboarded_at = now(), how_heard_at = now() where id = $1", [before0056.fresh]);
    }
    if (file.startsWith("0057_")) {
      await db.query("insert into board_templates (owner_id, sport, spec) values ($1, 'basketball', $2)", [before0056.withTeam, JSON.stringify(LOOK)]);
      await db.query(`update users set board_layouts = '{"basketball":"mine"}' where id = $1`, [before0056.withTeam]);
    }
    await db.query("begin");
    await db.query(readFileSync(new URL(file, DIR), "utf8"));
    await db.query("commit");
  }
}, 120_000);

afterAll(async () => {
  await db?.end();
  await admin?.query(`drop database if exists ${name} with (force)`);
  await admin?.end();
});

describe("the practice step (0056)", () => {
  it("is done already for accounts that had a first roster, and due for the others", async () => {
    expect(await welcomeStepOf(before0056.withTeam, db)).toBeNull();
    expect(await welcomeStepOf(before0056.fresh, db)).toBe("practice");
  });

  it("comes after how-heard and before the roster", async () => {
    const id = await newUser("order");
    expect(await welcomeStepOf(id, db)).toBe("about");
    await db.query("update users set onboarded_at = now() where id = $1", [id]);
    expect(await welcomeStepOf(id, db)).toBe("how-heard");
    await db.query("update users set how_heard_at = now() where id = $1", [id]);
    expect(await welcomeStepOf(id, db)).toBe("practice");
    expect(await finishPractice(id, db)).toBe(true);
    expect(await welcomeStepOf(id, db)).toBe("roster");
    await db.query("update users set first_roster_at = now() where id = $1", [id]);
    expect(await welcomeStepOf(id, db)).toBeNull();
  });

  it("is never shown to an account past its first roster (a booth partner)", async () => {
    const id = await newUser("partner");
    await db.query("update users set onboarded_at = now(), how_heard_at = now(), first_roster_at = now() where id = $1", [id]);
    expect(await welcomeStepOf(id, db)).toBeNull();
  });

  it("keeps the first time it was done, and touches no other account", async () => {
    const [a, b] = [await newUser("a"), await newUser("b")];
    await finishPractice(a, db);
    const first = (await db.query("select practice_at from users where id = $1", [a])).rows[0].practice_at;
    await finishPractice(a, db);
    expect((await db.query("select practice_at from users where id = $1", [a])).rows[0].practice_at).toEqual(first);
    expect((await db.query("select practice_at from users where id = $1", [b])).rows[0].practice_at).toBeNull();
    expect(await finishPractice(randomUUID(), db)).toBe(false);
  });
});

describe("your own boards (0057)", () => {
  const save = async (owner: string, name: string, template: BoardTemplate = LOOK) => {
    const saved = await saveBoard(owner, name, template, db);
    if (typeof saved === "string") throw new Error(saved);
    return saved;
  };

  it("keeps several, each with its name; the newest is the one its sport opens with, until another is picked", async () => {
    const id = await newUser("boards");
    await db.query(`update users set board_layouts = '{"football":"b"}' where id = $1`, [id]);
    expect(await listBoards(id, db)).toEqual([]);
    const one = await save(id, " Playoff  boxes ");
    const two = await save(id, "Sheet");
    expect(await layouts(id)).toEqual({ football: "b", basketball: `mine:${two.id}` });
    expect((await listBoards(id, db)).map((b) => [b.name, b.opensWith])).toEqual([
      ["Sheet", true],
      ["Playoff boxes", false],
    ]);
    expect(await openWith(id, one.id, db)).toBe(true);
    expect((await listBoards(id, db)).map((b) => [b.name, b.opensWith])).toEqual([
      ["Playoff boxes", true],
      ["Sheet", false],
    ]);
    // The … menu's own save.
    expect(await saveBoardLayout(id, "basketball", `mine:${two.id}`, db)).toBe(true);
    expect(await saveBoardLayout(id, "football", `mine:${two.id}`, db)).toBe(false);
  });

  it("keeps every one of our designs whole, as a layout (0062)", async () => {
    const id = await newUser("layouts");
    for (const { name, facts } of ALL_PRESETS) {
      const layout = compose(facts)!;
      expect(await saveBoard(id, name, layout, db), name).toMatchObject({ template: layout });
    }
    const saved = await listBoards(id, db);
    expect(new Map(saved.map((board) => [board.name, board.template]))).toEqual(new Map(ALL_PRESETS.map(({ name, facts }) => [name, compose(facts)])));
  });

  it("changes a saved board in place, only its owner's and only in its own sport (0063)", async () => {
    const [id, other] = [await newUser("edit"), await newUser("edit-other")];
    const [first, second] = ALL_PRESETS.filter(({ facts }) => facts.sport === "basketball");
    const football = ALL_PRESETS.find(({ facts }) => facts.sport === "football")!;
    const board = await saveBoardFacts(id, "Mine", first.facts, db);
    if (typeof board === "string") throw new Error(board);
    expect((await listBoards(id, db))[0].facts).toEqual(cleanFacts(first.facts));
    expect(await updateBoard(other, board.id, "Theirs", second.facts, db)).toBe("gone");
    expect(await updateBoard(id, board.id, "Mine", football.facts, db)).toBe("bad");
    expect(await updateBoard(id, board.id, " ", second.facts, db)).toBe("bad");
    expect(await updateBoard(id, board.id, "Mine too", second.facts, db)).toBe("saved");
    const [saved, ...rest] = await listBoards(id, db);
    expect(rest).toEqual([]);
    expect(saved).toMatchObject({ id: board.id, name: "Mine too", opensWith: true, template: compose(second.facts), facts: cleanFacts(second.facts) });
  });

  it("a design saved before facts were kept can still be edited; an old upload gets them from the board", async () => {
    const id = await newUser("no-facts");
    for (const { name, facts } of ALL_PRESETS) expect(typeof (await saveBoard(id, name, compose(facts), db))).toBe("object");
    for (const board of await listBoards(id, db)) expect(compose(board.facts!), board.name).toEqual(board.template);
    const old = await newUser("old-upload");
    await save(old, "Old");
    expect((await listBoards(old, db))[0].facts).toMatchObject({ sport: LOOK.sport, parts: [{ across: LOOK.columns, stats: LOOK.stats }] });
  });

  it("fills a board in with two of the owner's own teams in its sport, and nobody else's", async () => {
    const [me, other] = [await newUser("preview"), await newUser("preview-other")];
    const team = async (owner: string, school: string, sport = "basketball") =>
      (
        await db.query<{ id: string }>(
          "insert into rosters (owner_id, school, sport, season, roster_key) values ($1, $2, $3, '2026-27', $2 || '|' || $3) returning id",
          [owner, school, sport],
        )
      ).rows[0].id;
    const [away, home, football, theirs] = [
      await team(me, "Mesa Point"),
      await team(me, "Salem Ridge"),
      await team(me, "Mesa Point", "football"),
      await team(other, "Not Yours"),
    ];
    expect(await previewTeams(me, "basketball", away, home, db)).toMatchObject({ away: { school: "Mesa Point" }, home: { school: "Salem Ridge" } });
    expect(await previewTeams(me, "basketball", away, theirs, db)).toBeNull();
    expect(await previewTeams(me, "basketball", away, football, db)).toBeNull();
    expect(await previewTeams(me, "basketball", away, away, db)).toBeNull();
    expect(await previewTeams(me, "basketball", "not-an-id", home, db)).toBeNull();
  });

  it("holds a layout at the app's limit, and refuses one far past it", async () => {
    const id = await newUser("limit");
    // As jsonb prints it: a space after every comma and colon.
    const spec = { v: 2, page: Array.from({ length: 2_600 }, () => 1), more: { a: "x".repeat(10_000) } };
    expect(JSON.stringify(spec).length).toBeGreaterThan(15_000);
    await db.query("insert into board_templates (owner_id, sport, spec, name) values ($1, 'football', $2, 'Big')", [id, JSON.stringify(spec)]);
    await expect(
      db.query("insert into board_templates (owner_id, sport, spec, name) values ($1, 'football', $2, 'Too big')", [
        id,
        JSON.stringify({ a: "x".repeat(25_000) }),
      ]),
    ).rejects.toMatchObject({ code: "23514" });
  });

  it("renames and deletes", async () => {
    const id = await newUser("rename");
    const board = await save(id, "Old");
    expect(await renameBoard(id, board.id, "New", db)).toBe(true);
    expect(await renameBoard(id, board.id, " ", db)).toBe(false);
    expect((await listBoards(id, db)).map((b) => b.name)).toEqual(["New"]);
    expect(await deleteBoard(id, board.id, db)).toBe(true);
    expect(await deleteBoard(id, board.id, db)).toBe(false);
    expect(await listBoards(id, db)).toEqual([]);
  });

  it("refuses what isn't a board or has no name, and one past the most", async () => {
    const id = await newUser("bad");
    expect(await saveBoard(id, "X", { ...LOOK, lines: "dotted" }, db)).toBe("bad");
    expect(await saveBoard(id, "", LOOK, db)).toBe("bad");
    for (let i = 0; i < MAX_BOARDS; i++) await save(id, `Board ${i}`);
    expect(await saveBoard(id, "One more", LOOK, db)).toBe("full");
    expect(await listBoards(id, db)).toHaveLength(MAX_BOARDS);
  });

  it("is only ever the owner's", async () => {
    const [a, b] = [await newUser("owner"), await newUser("other")];
    const board = await save(a, "Mine");
    expect(await listBoards(b, db)).toEqual([]);
    expect(await openWith(b, board.id, db)).toBe(false);
    expect(await renameBoard(b, board.id, "Theirs", db)).toBe(false);
    expect(await deleteBoard(b, board.id, db)).toBe(false);
    expect(await saveBoardLayout(b, "basketball", `mine:${board.id}`, db)).toBe(false);
    expect(await layouts(b)).toEqual({});
    expect((await listBoards(a, db)).map((x) => x.name)).toEqual(["Mine"]);
  });

  it("goes with the account", async () => {
    const id = await newUser("deleted");
    await save(id, "Gone");
    await db.query("delete from users where id = $1", [id]);
    expect((await db.query("select count(*)::int as n from board_templates where owner_id = $1", [id])).rows[0].n).toBe(0);
  });

  it("the board saved before 0057 is kept, and still the one its sport opens with", async () => {
    const boards = await listBoards(before0056.withTeam, db);
    expect(boards.map((b) => [b.name, b.opensWith])).toEqual([["My board", true]]);
  });
});
