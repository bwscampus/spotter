import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { TallyRow, TallySnapshot } from "@/lib/recap/tally";
import { deleteGame, endGame, listGames, startNewGame } from "@/lib/server/repo/games";
import { getLiveGame } from "@/lib/server/repo/live";
import { getRecap, saveFinalScore, teachHeardAs } from "@/lib/server/repo/recap";

// The Post-Game Screen against a real Postgres (0052; Jed, Dec 5): End game
// saves the laptop's counts once, for the game's own players only; the recap
// reads them back as its two lists; the score saves in the order the teams
// are named; Teach saves a spelling only when it's safe; and a team's next
// upload drops its names from old recaps. A throwaway database is made from
// every migration and dropped afterwards. Every name is made up.

const ownerUrl = process.env.MIGRATION_DATABASE_URL;
if (!ownerUrl) throw new Error("Set MIGRATION_DATABASE_URL to the owner of a migrated database (CI's db job does).");

const DIR = new URL("../../db/migrations/", import.meta.url);
const FILES = readdirSync(DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort();
const name = `spotter_recap_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
let admin: pg.Client;
let db: pg.Client;

async function newUser(label: string): Promise<string> {
  const {
    rows: [{ id }],
  } = await db.query("insert into users (email, approved) values ($1, true) returning id", [`${label}-${randomUUID().slice(0, 8)}@example.com`]);
  return id;
}

/** A basketball team and its players, by last name. */
async function newTeam(owner: string, school: string, mascot: string, lasts: string[]): Promise<{ team: string; players: Record<string, string> }> {
  const {
    rows: [{ id: team }],
  } = await db.query(
    "insert into rosters (owner_id, school, mascot, sport, season, roster_key) values ($1, $2, $3, 'basketball', '2026-27', $4) returning id",
    [owner, school, mascot, `${school.toLowerCase()}-${randomUUID().slice(0, 6)}|basketball`],
  );
  const players: Record<string, string> = {};
  for (const [i, last] of lasts.entries()) {
    const {
      rows: [{ id }],
    } = await db.query(
      "insert into roster_players (roster_id, owner_id, sort_order, jersey, first_name, last_name) values ($1, $2, $3, $4, 'Sam', $5) returning id",
      [team, owner, i, String(i + 1), last],
    );
    players[last] = id;
  }
  return { team, players };
}

const counts = (id: string, more: Partial<Omit<TallyRow, "id">>): TallyRow => ({ id, said: 0, opened: 0, tapped: 0, heldBack: 0, closedFast: 0, ...more });

/** A live game between two new teams of the owner's: Harbor Point Mariners at home, Linden Grove Lions away. */
async function liveGame(owner: string, neutral = false) {
  const home = await newTeam(owner, "Harbor Point", "Mariners", ["Whitcombe", "Przybylski", "Abara"]);
  const away = await newTeam(owner, "Linden Grove", "Lions", ["Okafor", "Shabinsky"]);
  const made = await startNewGame(owner, { homeId: home.team, awayId: away.team, neutral, timeZone: "UTC" }, db);
  return { id: made!.id, home, away };
}

beforeAll(async () => {
  admin = new pg.Client({ connectionString: ownerUrl });
  await admin.connect();
  await admin.query(`create database ${name}`);
  const url = new URL(ownerUrl);
  url.pathname = `/${name}`;
  db = new pg.Client({ connectionString: url.toString() });
  await db.connect();
  for (const file of FILES) {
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

describe("End game saves the counts", () => {
  it("saves tiles shown and each player's counts, and the recap reads them back as its lists", async () => {
    const owner = await newUser("recap");
    const { id, home, away } = await liveGame(owner);
    const tally: TallySnapshot = {
      tiles: 14,
      players: [
        counts(home.players.Whitcombe, { said: 6, opened: 5, closedFast: 1 }),
        counts(home.players.Przybylski, { heldBack: 3, tapped: 2 }),
        counts(away.players.Okafor, { said: 9, opened: 7 }),
        counts(away.players.Shabinsky, { tapped: 2 }),
      ],
    };
    expect(await endGame(owner, id, tally, db)).toBe(true);

    const recap = (await getRecap(owner, id, db))!;
    expect(recap.view).toMatchObject({
      gameId: id,
      saved: true,
      tiles: 14,
      joiner: "at",
      teams: [
        { name: "Linden Grove Lions", score: null },
        { name: "Harbor Point Mariners", score: null },
      ],
      dropped: [],
    });
    expect(recap.view.said.map((row) => [row.player.last, row.player.team, row.count])).toEqual([
      ["Okafor", "Lions", 9],
      ["Whitcombe", "Mariners", 6],
    ]);
    expect(recap.view.missed.map((row) => [row.player.last, row.heldBack, row.closedFast, row.tapped])).toEqual([
      ["Przybylski", 3, 0, 2],
      ["Shabinsky", 0, 0, 2],
      ["Whitcombe", 0, 1, 0],
    ]);
    expect(recap.view.missed[0].player).toMatchObject({ id: home.players.Przybylski, teamId: home.team, first: "Sam", pronunciation: null });
    // The players spreadsheet (Jed, Dec 6): every player with saved counts, away team first.
    expect(recap.counted.map((row) => [row.player.team, row.player.last, row.said, row.opened, row.tapped])).toEqual([
      ["Lions", "Okafor", 9, 7, 0],
      ["Lions", "Shabinsky", 0, 0, 2],
      ["Mariners", "Whitcombe", 6, 5, 0],
      ["Mariners", "Przybylski", 0, 0, 2],
    ]);
    // Both teams' names for the page's Teach check, whether or not they were named.
    expect(recap.teach.home.map((p) => p.last)).toEqual(["Whitcombe", "Przybylski", "Abara"]);
    expect(recap.teach.away.map((p) => p.last)).toEqual(["Okafor", "Shabinsky"]);
    // Home's "Tiles shown" reads the same number.
    const { rows } = await db.query(
      "select cards_shown, recap_at is not null as kept, recap_home_players, recap_away_players from called_games where id = $1",
      [id],
    );
    expect(rows[0]).toEqual({ cards_shown: 14, kept: true, recap_home_players: 2, recap_away_players: 2 });
  });

  it("keeps only players of the game's two teams: another account's, another team's and unknown ids are dropped", async () => {
    const owner = await newUser("scope");
    const { id, home } = await liveGame(owner);
    const third = await newTeam(owner, "Mesa Grande", "Coyotes", ["Delacroix"]);
    const stranger = await newUser("scope-other");
    const theirs = await newTeam(stranger, "Cedar Hollow", "Owls", ["Farrow"]);
    await endGame(
      owner,
      id,
      {
        tiles: 4,
        players: [
          counts(home.players.Abara, { said: 2 }),
          counts(third.players.Delacroix, { said: 5 }),
          counts(theirs.players.Farrow, { said: 5 }),
          counts(randomUUID(), { said: 5 }),
        ],
      },
      db,
    );
    const { rows } = await db.query("select player_id, owner_id from game_recap_players where game_id = $1", [id]);
    expect(rows).toEqual([{ player_id: home.players.Abara, owner_id: owner }]);
    expect((await getRecap(owner, id, db))!.view.said.map((row) => row.player.last)).toEqual(["Abara"]);
  });

  it("saves once: a second End, from this laptop or another, changes nothing", async () => {
    const owner = await newUser("once");
    const { id, home, away } = await liveGame(owner);
    await endGame(owner, id, { tiles: 3, players: [counts(home.players.Abara, { said: 3 })] }, db);
    expect(await endGame(owner, id, { tiles: 99, players: [counts(home.players.Abara, { said: 50 }), counts(away.players.Okafor, { said: 50 })] }, db)).toBe(
      true,
    );
    const { view } = (await getRecap(owner, id, db))!;
    expect(view.tiles).toBe(3);
    expect(view.said.map((row) => [row.player.last, row.count])).toEqual([["Abara", 3]]);
  });

  it("ends the game with no recap when the counts never arrived, and saves an empty game as an empty recap", async () => {
    const owner = await newUser("none");
    const lost = await liveGame(owner);
    expect(await endGame(owner, lost.id, null, db)).toBe(true);
    expect((await getRecap(owner, lost.id, db))!.view).toMatchObject({ saved: false, tiles: 0, said: [], missed: [] });

    const quiet = await liveGame(owner);
    await endGame(owner, quiet.id, { tiles: 0, players: [] }, db);
    expect((await getRecap(owner, quiet.id, db))!.view).toMatchObject({ saved: true, tiles: 0, said: [], missed: [], dropped: [] });
  });

  it("another account's game isn't ended and has no recap; neither has a live game", async () => {
    const owner = await newUser("mine");
    const other = await newUser("mine-other");
    const { id, home } = await liveGame(owner);
    expect(await getRecap(owner, id, db)).toBeNull();
    expect(await endGame(other, id, { tiles: 1, players: [counts(home.players.Abara, { said: 1 })] }, db)).toBe(false);
    await endGame(owner, id, { tiles: 1, players: [] }, db);
    expect(await getRecap(other, id, db)).toBeNull();
    expect(await getRecap(owner, "not-an-id", db)).toBeNull();
  });

  it("the database refuses a count out of range and a row that crosses accounts", async () => {
    const owner = await newUser("checks");
    const other = await newUser("checks-other");
    const { id, home } = await liveGame(owner);
    const insert = (ownerId: string, said: number) =>
      db.query("insert into game_recap_players (owner_id, game_id, player_id, said) values ($1, $2, $3, $4)", [ownerId, id, home.players.Abara, said]);
    await expect(insert(owner, 10_000)).rejects.toMatchObject({ code: "23514" });
    await expect(insert(other, 1)).rejects.toMatchObject({ code: "23503" });
  });
});

describe("the final score", () => {
  it("saves in the order the teams are named, shows in Games the same way, and clears", async () => {
    const owner = await newUser("score");
    const { id } = await liveGame(owner);
    // Not while the game is live.
    expect(await saveFinalScore(owner, id, { first: 51, second: 58 }, db)).toBe(false);
    await endGame(owner, id, null, db);
    expect(await saveFinalScore(await newUser("score-other"), id, { first: 51, second: 58 }, db)).toBe(false);

    // Away first: Linden Grove Lions 51 at Harbor Point Mariners 58.
    expect(await saveFinalScore(owner, id, { first: 51, second: 58 }, db)).toBe(true);
    const { rows } = await db.query("select home_score, away_score from called_games where id = $1", [id]);
    expect(rows[0]).toEqual({ home_score: 58, away_score: 51 });
    expect((await getRecap(owner, id, db))!.view.teams).toEqual([
      { name: "Linden Grove Lions", score: 51 },
      { name: "Harbor Point Mariners", score: 58 },
    ]);
    expect((await listGames(owner, db)).find((g) => g.id === id)?.finalScore).toBe("51-58");

    expect(await saveFinalScore(owner, id, { first: null, second: null }, db)).toBe(true);
    expect((await listGames(owner, db)).find((g) => g.id === id)?.finalScore).toBeNull();
  });

  it("at a neutral site, Team 1 (home) comes first", async () => {
    const owner = await newUser("neutral");
    const { id } = await liveGame(owner, true);
    await endGame(owner, id, null, db);
    await saveFinalScore(owner, id, { first: 70, second: 64 }, db);
    const { view } = (await getRecap(owner, id, db))!;
    expect(view.joiner).toBe("vs.");
    expect(view.teams).toEqual([
      { name: "Harbor Point Mariners", score: 70 },
      { name: "Linden Grove Lions", score: 64 },
    ]);
    expect((await listGames(owner, db)).find((g) => g.id === id)?.finalScore).toBe("70-64");
  });
});

describe("Teach it", () => {
  it("saves a safe spelling on the player, and the next game listens for it", async () => {
    const owner = await newUser("teach");
    const { id, home, away } = await liveGame(owner);
    await endGame(owner, id, { tiles: 0, players: [counts(home.players.Przybylski, { heldBack: 2 })] }, db);
    expect(await teachHeardAs(owner, id, home.players.Przybylski, "  Prisbilski ", db)).toEqual({ ok: true });
    const { rows } = await db.query("select heard_as from roster_players where id = $1", [home.players.Przybylski]);
    expect(rows[0].heard_as).toEqual(["prisbilski"]);
    // Taught already: not saved twice.
    expect(await teachHeardAs(owner, id, home.players.Przybylski, "prisbilski", db)).toEqual({ ok: false, why: "known" });

    const next = await startNewGame(owner, { homeId: home.team, awayId: away.team, neutral: false, timeZone: "UTC" }, db);
    const game = await getLiveGame(owner, next!.id, db);
    if (!game || game === "ended") throw new Error("the next game didn't start");
    expect(game.voice.home.find((p) => p.rosterId === home.players.Przybylski)?.spoken_forms).toContain("prisbilski");
  });

  it("refuses a spelling that sounds like another player, a game word, and a player who isn't in the game", async () => {
    const owner = await newUser("refuse");
    const { id, home } = await liveGame(owner);
    const third = await newTeam(owner, "Mesa Grande", "Coyotes", ["Delacroix"]);
    await endGame(owner, id, { tiles: 0, players: [] }, db);
    expect(await teachHeardAs(owner, id, home.players.Przybylski, "shabinski", db)).toEqual({ ok: false, why: "sounds_like" });
    expect(await teachHeardAs(owner, id, home.players.Przybylski, "quarter", db)).toEqual({ ok: false, why: "game_word" });
    expect(await teachHeardAs(owner, id, third.players.Delacroix, "delacrow", db)).toEqual({ ok: false, why: "gone" });
    const { rows } = await db.query("select count(*)::int as taught from roster_players where owner_id = $1 and heard_as <> '{}'", [owner]);
    expect(rows[0].taught).toBe(0);
  });

  it("is not found for another account's game or player, and stops at eight spellings", async () => {
    const owner = await newUser("cap");
    const other = await newUser("cap-other");
    const { id, home } = await liveGame(owner);
    const live = await liveGame(owner);
    await endGame(owner, id, { tiles: 0, players: [] }, db);
    expect(await teachHeardAs(other, id, home.players.Przybylski, "prisbilski", db)).toEqual({ ok: false, why: "not_found" });
    expect(await teachHeardAs(owner, id, "not-an-id", "prisbilski", db)).toEqual({ ok: false, why: "not_found" });
    // Only from an ended game's recap.
    expect(await teachHeardAs(owner, live.id, live.home.players.Przybylski, "prisbilski", db)).toEqual({ ok: false, why: "not_found" });

    await db.query("update roster_players set heard_as = $2 where id = $1", [
      home.players.Przybylski,
      ["a1", "a2", "a3", "a4", "a5", "a6", "a7", "a8"].map((x) => `zzz${x}`),
    ]);
    expect(await teachHeardAs(owner, id, home.players.Przybylski, "prisbilski", db)).toEqual({ ok: false, why: "full" });
  });
});

describe("what happens to a recap later", () => {
  it("a team's next upload drops its names; the score, the tiles and the other team stay", async () => {
    const owner = await newUser("upload");
    const { id, home, away } = await liveGame(owner);
    await endGame(owner, id, { tiles: 8, players: [counts(home.players.Whitcombe, { said: 4 }), counts(away.players.Okafor, { said: 2, heldBack: 1 })] }, db);
    await saveFinalScore(owner, id, { first: 51, second: 58 }, db);

    // The upload saves the whole roster again (save_roster): every player is a new row.
    await db.query("select public.save_roster($1, $2::jsonb, $3::jsonb)", [
      owner,
      JSON.stringify({ id: home.team, school: "Harbor Point", mascot: "Mariners", sport: "basketball" }),
      JSON.stringify([
        { jersey: "1", first_name: "Sam", last_name: "Whitcombe" },
        { jersey: "2", first_name: "Sam", last_name: "Przybylski" },
      ]),
    ]);
    const { view } = (await getRecap(owner, id, db))!;
    expect(view).toMatchObject({ saved: true, tiles: 8, dropped: [{ team: "Mariners", why: "uploaded" }] });
    expect(view.teams.map((team) => team.score)).toEqual([51, 58]);
    expect(view.said.map((row) => row.player.last)).toEqual(["Okafor"]);
    expect(view.missed.map((row) => row.player.last)).toEqual(["Okafor"]);
  });

  it("a deleted team's names go with it, and the recap still opens", async () => {
    const owner = await newUser("deleted");
    const { id, home, away } = await liveGame(owner);
    await endGame(owner, id, { tiles: 2, players: [counts(home.players.Whitcombe, { said: 1 }), counts(away.players.Okafor, { said: 1 })] }, db);
    await db.query("delete from rosters where id = $1", [away.team]);
    const { view, teach } = (await getRecap(owner, id, db))!;
    expect(view.teams[0]).toEqual({ name: "Linden Grove", score: null });
    expect(view.dropped).toEqual([{ team: "Linden Grove", why: "deleted" }]);
    expect(view.said.map((row) => row.player.last)).toEqual(["Whitcombe"]);
    expect(teach.away).toEqual([]);
  });

  it("deleting the game deletes its counts", async () => {
    const owner = await newUser("gone");
    const { id, home } = await liveGame(owner);
    await endGame(owner, id, { tiles: 1, players: [counts(home.players.Abara, { tapped: 1 })] }, db);
    expect(await deleteGame(owner, id, db)).toBe(true);
    const { rows } = await db.query("select count(*)::int as left from game_recap_players where game_id = $1", [id]);
    expect(rows[0].left).toBe(0);
    expect(await getRecap(owner, id, db)).toBeNull();
  });
});
