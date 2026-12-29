import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { endGame, listGames, scheduleGame, startNewGame, startScheduledGame } from "@/lib/server/repo/games";
import { getGameMatchup, getLiveGame, getTestBoard, saveBoardLayout, saveBoardOrder, saveNamePick } from "@/lib/server/repo/live";
import { getStatsGame, hasFeed, saveFeed } from "@/lib/server/repo/liveStats";
import { schedulesFor } from "@/lib/server/repo/schedule";

// Start game and End game against a real Postgres (Phase 5): a scheduled
// game turns live whatever its day, a game
// started without scheduling gets its own live row (and reopens), End game
// marks it ended, and the live screen reads only the owner's game. A
// throwaway database is made from every migration and dropped afterwards.
// Every name is made up.

const ownerUrl = process.env.MIGRATION_DATABASE_URL;
if (!ownerUrl) throw new Error("Set MIGRATION_DATABASE_URL to the owner of a migrated database (CI's db job does).");

const DIR = new URL("../../db/migrations/", import.meta.url);
const FILES = readdirSync(DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort();
const name = `spotter_live_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
let admin: pg.Client;
let db: pg.Client;

async function newUser(label: string): Promise<string> {
  const {
    rows: [{ id }],
  } = await db.query("insert into users (email, approved) values ($1, true) returning id", [`${label}-${randomUUID().slice(0, 8)}@example.com`]);
  return id;
}

/** A basketball team with one player, who has a stat line. */
async function newTeam(owner: string, school: string, last: string): Promise<{ team: string; player: string }> {
  const {
    rows: [{ id: team }],
  } = await db.query(
    "insert into rosters (owner_id, school, mascot, sport, season, roster_key) values ($1, $2, 'Mariners', 'basketball', '2026-27', $3) returning id",
    [owner, school, `${school.toLowerCase()}-${randomUUID().slice(0, 6)}|basketball`],
  );
  const {
    rows: [{ id: player }],
  } = await db.query(
    "insert into roster_players (roster_id, owner_id, sort_order, jersey, first_name, last_name, season_lines) values ($1, $2, 0, '4', 'Jeremiah', $3, $4) returning id",
    [team, owner, last, ["GP 10, FGA 120, REB 60"]],
  );
  return { team, player };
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

const DAY = 24 * 60 * 60 * 1000;

async function scheduled(owner: string, home: string, away: string, startsAt: Date) {
  const made = await scheduleGame(owner, { homeId: home, awayId: away, neutral: false, startsAt, timeZone: "UTC", picks: [] }, db);
  return made!.id;
}

describe("startScheduledGame", () => {
  it("starts a game before its day too (Jed, Dec 7)", async () => {
    const owner = await newUser("early");
    const home = await newTeam(owner, "Harbor Point", "Smith");
    const away = await newTeam(owner, "Linden Grove", "Okafor");
    const id = await scheduled(owner, home.team, away.team, new Date(Date.now() + 3 * DAY));
    expect(await startScheduledGame(owner, id, db)).toEqual({ outcome: "live", id });
    const { rows } = await db.query("select status, started_at is not null as started from called_games where id = $1", [id]);
    expect(rows[0]).toEqual({ status: "live", started: true });
  });

  it("turns the game live on its day, copying the schools and sport, and reopens it after", async () => {
    const owner = await newUser("today");
    const home = await newTeam(owner, "Harbor Point", "Smith");
    const away = await newTeam(owner, "Linden Grove", "Okafor");
    const id = await scheduled(owner, home.team, away.team, new Date(Date.now() + 60_000));
    expect(await startScheduledGame(owner, id, db)).toEqual({ outcome: "live", id });
    const { rows } = await db.query("select status, home_school, away_school, sport, started_at is not null as started from called_games where id = $1", [id]);
    expect(rows[0]).toEqual({ status: "live", home_school: "Harbor Point", away_school: "Linden Grove", sport: "basketball", started: true });
    expect(await startScheduledGame(owner, id, db)).toEqual({ outcome: "live", id });
  });

  it("is null for another account's game or a malformed id, and says when a team is gone", async () => {
    const owner = await newUser("scope");
    const home = await newTeam(owner, "Harbor Point", "Smith");
    const away = await newTeam(owner, "Linden Grove", "Okafor");
    const id = await scheduled(owner, home.team, away.team, new Date(Date.now() + 60_000));
    expect(await startScheduledGame(await newUser("scope-other"), id, db)).toBeNull();
    expect(await startScheduledGame(owner, "not-an-id", db)).toBeNull();
    await db.query("delete from rosters where id = $1", [away.team]);
    expect(await startScheduledGame(owner, id, db)).toEqual({ outcome: "team_gone", id });
  });
});

describe("getTestBoard", () => {
  it("draws a scheduled game's board, offers Start game only from its day, and says why when it can't", async () => {
    const owner = await newUser("test-board");
    const home = await newTeam(owner, "Harbor Point", "Smith");
    const away = await newTeam(owner, "Linden Grove", "Okafor");
    const later = await scheduled(owner, home.team, away.team, new Date(Date.now() + 3 * DAY));
    const early = await getTestBoard(owner, later, new Date(), db);
    expect(early).toMatchObject({ gameDay: false, game: { id: later } });
    const today = await scheduled(owner, home.team, away.team, new Date(Date.now() + 60_000));
    expect(await getTestBoard(owner, today, new Date(), db)).toMatchObject({ gameDay: true });

    expect(await getTestBoard(await newUser("test-board-other"), later, new Date(), db)).toBeNull();
    expect(await getTestBoard(owner, "not-an-id", new Date(), db)).toBeNull();

    await startScheduledGame(owner, today, db);
    expect(await getTestBoard(owner, today, new Date(), db)).toBe("live");
    expect(await endGame(owner, today, null, db)).toBe(true);
    expect(await getTestBoard(owner, today, new Date(), db)).toBe("ended");

    // A deleted team: the page says so, not a 404.
    await db.query("delete from rosters where id = $1", [away.team]);
    expect(await getTestBoard(owner, later, new Date(), db)).toBe("team_gone");
  });
});

describe("startNewGame", () => {
  it("makes a live game for the owner's two teams, and reopens it when pressed again", async () => {
    const owner = await newUser("new");
    const home = await newTeam(owner, "Harbor Point", "Smith");
    const away = await newTeam(owner, "Linden Grove", "Okafor");
    const request = { homeId: home.team, awayId: away.team, neutral: true, timeZone: "America/Chicago" };
    const made = await startNewGame(owner, request, db);
    expect(made).not.toBeNull();
    expect(await startNewGame(owner, request, db)).toEqual(made);
    const { rows } = await db.query("select status, neutral_site, game_date is not null as dated from called_games where id = $1", [made!.id]);
    expect(rows[0]).toEqual({ status: "live", neutral_site: true, dated: true });
  });

  it("is null for another account's team or the same team twice", async () => {
    const owner = await newUser("new-scope");
    const home = await newTeam(owner, "Harbor Point", "Smith");
    const theirs = await newTeam(await newUser("new-other"), "Linden Grove", "Okafor");
    expect(await startNewGame(owner, { homeId: home.team, awayId: theirs.team, neutral: false, timeZone: "UTC" }, db)).toBeNull();
    expect(await startNewGame(owner, { homeId: home.team, awayId: home.team, neutral: false, timeZone: "UTC" }, db)).toBeNull();
  });
});

describe("endGame", () => {
  it("ends a live game once, keeps saying yes, and lists it as completed", async () => {
    const owner = await newUser("end");
    const home = await newTeam(owner, "Harbor Point", "Smith");
    const away = await newTeam(owner, "Linden Grove", "Okafor");
    const made = await startNewGame(owner, { homeId: home.team, awayId: away.team, neutral: false, timeZone: "UTC" }, db);
    // Live, it's listed as live (Games' "Live now", with Resume); ended, as completed.
    expect((await listGames(owner, db)).find((g) => g.id === made!.id)?.kind).toBe("live");
    expect(await endGame(await newUser("end-other"), made!.id, null, db)).toBe(false);
    expect(await endGame(owner, made!.id, null, db)).toBe(true);
    expect(await endGame(owner, made!.id, null, db)).toBe(true);
    expect((await listGames(owner, db)).find((g) => g.id === made!.id)?.kind).toBe("completed");
    expect(await getLiveGame(owner, made!.id, db)).toBe("ended");
    expect(await getGameMatchup(owner, made!.id, db)).toEqual({
      home: "Harbor Point Mariners",
      away: "Linden Grove Mariners",
      neutral: false,
      status: "ended",
    });
  });

  it("won't end a game that never started", async () => {
    const owner = await newUser("end-draft");
    const home = await newTeam(owner, "Harbor Point", "Smith");
    const away = await newTeam(owner, "Linden Grove", "Okafor");
    const id = await scheduled(owner, home.team, away.team, new Date(Date.now() + 3 * DAY));
    expect(await endGame(owner, id, null, db)).toBe(false);
  });
});

describe("getLiveGame", () => {
  it("reads both teams, their players, notes and schedules, and the board this sport opens with", async () => {
    const owner = await newUser("live");
    const home = await newTeam(owner, "Harbor Point", "Smith");
    const away = await newTeam(owner, "Linden Grove", "Okafor");
    await db.query("update rosters set storylines = $2, coach = 'Dana Whitfield', primary_color = '#7a1f2b' where id = $1", [
      home.team,
      ["Nine straight home wins"],
    ]);
    await db.query(
      "insert into schedule_games (team_id, owner_id, game_date, opponent, site, team_score, opponent_score) values ($1, $2, '2026-11-20', 'Pine Hollow', 'A', 70, 60)",
      [home.team, owner],
    );
    const made = await startNewGame(owner, { homeId: home.team, awayId: away.team, neutral: false, timeZone: "UTC" }, db);
    const game = await getLiveGame(owner, made!.id, db);
    if (!game || game === "ended") throw new Error("expected a live game");
    expect(game).toMatchObject({ sport: "basketball", layout: "boxes", neutral: false, orders: { home: null, away: null } });
    expect(game.home).toMatchObject({
      school: "Harbor Point",
      coach: "Dana Whitfield",
      storylines: ["Nine straight home wins"],
      record: "1-0",
      color: "#7a1f2b",
    });
    expect(game.home.players).toEqual([
      expect.objectContaining({
        id: home.player,
        last: "Smith",
        lead: [
          { label: "FGA", value: "120", scoring: true },
          { label: "REB", value: "60" },
        ],
      }),
    ]);
    expect(game.away).toMatchObject({ school: "Linden Grove", storylines: [], coach: null, record: null });

    expect(await saveBoardLayout(owner, "basketball", "rows", db)).toBe(true);
    // A board that was removed can't be saved again, and one saved before opens the built-in board in Boxes (Jed, Dec 22).
    expect(await saveBoardLayout(owner, "basketball", "b", db)).toBe(false);
    expect(await getLiveGame(owner, made!.id, db)).toMatchObject({ layout: "rows" });
    await db.query(`update users set board_layouts = '{"basketball":"c"}' where id = $1`, [owner]);
    expect(await getLiveGame(owner, made!.id, db)).toMatchObject({ layout: "boxes" });
    expect(await getLiveGame(await newUser("live-other"), made!.id, db)).toBeNull();
    expect(await getLiveGame(owner, "not-an-id", db)).toBeNull();
  });

  it("keeps the announcer's order for one game and team, through a roster save, and only for the owner (Jed, Dec 22)", async () => {
    const owner = await newUser("order");
    const other = await newUser("order-other");
    const home = await newTeam(owner, "Harbor Point", "Smith");
    const away = await newTeam(owner, "Linden Grove", "Okafor");
    const teams = { homeId: home.team, awayId: away.team, neutral: false, timeZone: "UTC" };
    const made = await startNewGame(owner, teams, db);
    const ordersOf = async (id: string) => {
      const game = await getLiveGame(owner, id, db);
      if (!game || game === "ended") throw new Error("expected a live game");
      return game.orders;
    };
    expect(await saveBoardOrder(owner, made!.id, "away", { start: ["bench:okafor|4"], bench: [] }, db)).toBe(true);
    expect(await ordersOf(made!.id)).toEqual({ home: null, away: { start: ["bench:okafor|4"], bench: [] } });
    // A second drop replaces it: one row a game and team.
    expect(await saveBoardOrder(owner, made!.id, "away", { start: [], bench: ["bench:okafor|4"] }, db)).toBe(true);
    expect(await ordersOf(made!.id)).toEqual({ home: null, away: { start: [], bench: ["bench:okafor|4"] } });
    const {
      rows: [{ n }],
    } = await db.query("select count(*)::int as n from board_orders where game_id = $1", [made!.id]);
    expect(n).toBe(1);

    // Nobody else's, and nothing that isn't an order or a game.
    expect(await saveBoardOrder(other, made!.id, "away", { start: ["x"] }, db)).toBe(false);
    expect(await saveBoardOrder(owner, "not-an-id", "away", { start: ["x"] }, db)).toBe(false);
    expect(await saveBoardOrder(owner, made!.id, "away", {}, db)).toBe(false);
    expect((await ordersOf(made!.id)).away).toEqual({ start: [], bench: ["bench:okafor|4"] });

    // Another game with the same teams starts fresh, and an ended game's order is done changing.
    await endGame(owner, made!.id, null, db);
    expect(await saveBoardOrder(owner, made!.id, "away", { start: ["x"] }, db)).toBe(false);
    const next = await startNewGame(owner, teams, db);
    expect(await ordersOf(next!.id)).toEqual({ home: null, away: null });
  });

  it("reads what the voice step listens for: spoken forms, heard-as words, spotting and the game's picks", async () => {
    const owner = await newUser("voice");
    const home = await newTeam(owner, "Harbor Point", "Tuipulotu");
    const away = await newTeam(owner, "Linden Grove", "Okafor");
    await db.query("update roster_players set heard_as = $2, pronunciations = $3, spot_mode = 'exact_only' where id = $1", [
      home.player,
      ["two pull o two"],
      ["too-ee-poo-LOH-too"],
    ]);
    const made = await startNewGame(owner, { homeId: home.team, awayId: away.team, neutral: false, timeZone: "UTC" }, db);
    await db.query("update called_games set name_picks = $2 where id = $1", [made!.id, [away.player]]);
    const game = await getLiveGame(owner, made!.id, db);
    if (!game || game === "ended") throw new Error("expected a live game");
    expect(game.voice.picks).toEqual([away.player]);
    expect(game.voice.home).toEqual([
      expect.objectContaining({ rosterId: home.player, last_name: "Tuipulotu", first_name: "Jeremiah", jersey: "4", spot_mode: "exact_only" }),
    ]);
    // The name, and the heard-as words, as forms the matcher listens for.
    expect(game.voice.home[0].spoken_forms).toContain("tuipulotu");
    expect(game.voice.home[0].spoken_forms.join(" ")).toMatch(/two pull o two|twopullotwo/);
    expect(game.voice.away).toEqual([expect.objectContaining({ rosterId: away.player, spot_mode: "normal" })]);
  });

  it("saves a live pick for the owner's live game only, replacing the group's old one", async () => {
    const owner = await newUser("pick");
    const home = await newTeam(owner, "Harbor Point", "Carter");
    const away = await newTeam(owner, "Linden Grove", "Carter");
    const made = await startNewGame(owner, { homeId: home.team, awayId: away.team, neutral: false, timeZone: "UTC" }, db);
    const group = [home.player, away.player];
    const picks = async () => (await db.query("select name_picks from called_games where id = $1", [made!.id])).rows[0].name_picks;

    expect(await saveNamePick(owner, made!.id, [away.player], group, db)).toBe(true);
    expect(await picks()).toEqual([away.player]);
    expect(await saveNamePick(owner, made!.id, [home.player], group, db)).toBe(true);
    expect(await picks()).toEqual([home.player]);

    // Another account, a player from another team, a keep outside the group, a bad id: nothing changes.
    const other = await newUser("pick-other");
    const stranger = await newTeam(other, "Briar Point", "Carter");
    expect(await saveNamePick(other, made!.id, [away.player], group, db)).toBe(false);
    expect(await saveNamePick(owner, made!.id, [stranger.player], [home.player, stranger.player], db)).toBe(false);
    expect(await saveNamePick(owner, made!.id, [away.player], [home.player], db)).toBe(false);
    expect(await saveNamePick(owner, "not-an-id", [away.player], group, db)).toBe(false);
    expect(await saveNamePick(owner, made!.id, ["nope"], ["nope"], db)).toBe(false);
    expect(await picks()).toEqual([home.player]);

    // Once the game is over, picks don't change.
    await endGame(owner, made!.id, null, db);
    expect(await saveNamePick(owner, made!.id, [away.player], group, db)).toBe(false);
  });

  it("reads schedules only for the owner's teams", async () => {
    const owner = await newUser("sched");
    const mine = await newTeam(owner, "Harbor Point", "Smith");
    const theirs = await newTeam(await newUser("sched-other"), "Linden Grove", "Okafor");
    await db.query(
      "insert into schedule_games (team_id, owner_id, game_date, opponent, site) select id, owner_id, '2026-12-01', 'Briar Point', 'H' from rosters where id = any($1::uuid[])",
      [[mine.team, theirs.team]],
    );
    const map = await schedulesFor(owner, [mine.team, theirs.team, "bad"], db);
    expect(map.get(mine.team)).toHaveLength(1);
    expect(map.get(theirs.team)).toEqual([]);
  });
});

describe("a game's live stats feed (0064)", () => {
  it("is the owner's own basketball game's, and only ever a SIDEARM school and sport", async () => {
    const [owner, other] = [await newUser("feed"), await newUser("feed-other")];
    const home = await newTeam(owner, "Harbor Point", "Smith");
    const away = await newTeam(owner, "Linden Grove", "Okafor");
    const id = await scheduled(owner, home.team, away.team, new Date(Date.now() + DAY));
    expect(await hasFeed(owner, id, db)).toBe(false);
    expect(await saveFeed(other, id, "harborpoint/mbball", db)).toBe(false);
    expect(await getStatsGame(other, id, db)).toBeNull();
    expect(await getStatsGame(owner, "nope", db)).toBeNull();
    expect(await saveFeed(owner, id, "harborpoint/mbball", db)).toBe(true);
    expect(await hasFeed(owner, id, db)).toBe(true);
    expect(await hasFeed(other, id, db)).toBe(false);
    expect(await getStatsGame(owner, id, db)).toMatchObject({
      feed: "harborpoint/mbball",
      home: { school: "Harbor Point", players: [{ id: home.player, jersey: "4", last: "Smith" }] },
      away: { school: "Linden Grove", players: [{ id: away.player }] },
    });
    for (const bad of ["10.0.0.5/mbball", "harborpoint.com/mbball", "https://example.com/x", "a/b/mbball", "../mbball", "a/football"])
      await expect(saveFeed(owner, id, bad, db)).rejects.toMatchObject({ code: "23514" });
    expect(await saveFeed(owner, id, null, db)).toBe(true);
    expect(await hasFeed(owner, id, db)).toBe(false);
    await db.query("update called_games set sport = 'volleyball' where id = $1", [id]);
    expect(await getStatsGame(owner, id, db)).toBeNull();
  });
});
