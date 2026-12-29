import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hasPlayed, lineText, type FeedPlayer, type RosterTeam } from "@/lib/live/stats/box";
import { matchPlayers, orient, sameJersey, viewOf } from "@/lib/live/stats/match";
import { folderIn, parseAddress, readSidearm } from "@/lib/live/stats/sidearm";
import { ago, barText, lineLabel, type LiveStats, type Read } from "@/lib/live/stats/view";
import { feedUrl, findFeed, forgetFeeds, keyHeader, mayUseLiveStats, readFeed } from "@/lib/server/liveStats";
import * as publicHost from "@/lib/server/publicHost";
import { HEADERS, isPublicAddress, publicLookup, readPublic } from "@/lib/server/publicHost";
import { line, sidearmGame, type Row } from "./fixtures/sidearmGame";

// Live stats from SIDEARM (Jed, Dec 29): "EVERYTHING NEEDS TO BE ACCURATE". What the feed doesn't say is left out, a player
// who isn't surely ours is left off, and old numbers never read as new. Every name is made up.

const falcons: RosterTeam = {
  school: "Ashford Glen",
  mascot: "Falcons",
  players: [
    { id: "zero", jersey: "0", last: "Pruitt" },
    { id: "double", jersey: "00", last: "Nwachukwu" },
    { id: "five", jersey: "5", last: "Przybylski" },
    { id: "carter", jersey: "11", last: "Carter Jr." },
  ],
};
const comets: RosterTeam = { school: "Kettle Creek", mascot: "Comets", players: [{ id: "three", jersey: "3", last: "Hargrove" }] };
const box = (options?: Parameters<typeof sidearmGame>[0]) => readSidearm(sidearmGame(options))!;
const NOW = 1_000_000;
const read = (from = box(), extra: Partial<Read> = {}): Read => ({ box: from, readAt: NOW, changedAt: NOW, problem: null, ...extra });
const view = (r = read(), date: string | null = "2026-12-11") => viewOf(r, falcons, comets, date, NOW) as LiveStats;

describe("a pasted address", () => {
  it.each([
    ["https://sidearmstats.com/harborstate/mbball/", "harborstate/mbball"],
    ["sidearmstats.com/harborstate/WBBALL/game.json?x=1#top", "harborstate/wbball"],
    ["http://www.sidearmstats.com/harborstate/mbball", "harborstate/mbball"],
  ])("%s", (typed, feed) => expect(parseAddress(typed)).toEqual({ ok: true, feed }));

  // The shape of the first real link Jed was given.
  it.each([
    ["https://harborstate.com/sidearmstats/wbball/summary", { host: "harborstate.com", sport: "wbball" }],
    ["www.harborstate.edu/sidearmstats/mbball", { host: "www.harborstate.edu", sport: "mbball" }],
  ])("a school's own page: %s", (typed, school) => expect(parseAddress(typed)).toEqual({ ok: true, school }));

  it("takes the school's SIDEARM name from its page, only when it's there once and plain", () => {
    expect(folderIn('window.client_shortname = "x"; window.livestats_foldername = "harbor";')).toBe("harbor");
    for (const page of [
      "",
      'window.livestats_foldername = "";',
      'window.livestats_foldername = "../a";',
      'window.livestats_foldername="a";window.livestats_foldername="b";',
    ])
      expect(folderIn(page)).toBeNull();
  });

  it.each([
    ["https://example.com/harborstate/mbball", "other_site"],
    ["https://sidearmstats.com.example.com/a/mbball", "other_site"],
    ["https://sidearmstats.com@127.0.0.1/a/mbball", "not_an_address"],
    ["http://169.254.169.254/a/mbball", "other_site"],
    ["https://sidearmstats.com:8080/a/mbball", "not_an_address"],
    ["file:///etc/passwd", "not_an_address"],
    ["https://sidearmstats.com/harborstate/football", "no_game"],
    ["https://sidearmstats.com/%2e%2e%2fadmin/mbball", "no_game"],
    ["", "not_an_address"],
    ["https://harborstate.com/schedule", "other_site"],
    ["https://harborstate.com/sidearmstats/football/summary", "no_game"],
    ["https://user:pass@harborstate.com/sidearmstats/mbball", "not_an_address"],
    ["https://harborstate.com:8443/sidearmstats/mbball", "not_an_address"],
    ["https://10.0.0.5/sidearmstats/mbball", "other_site"],
    ["https://2130706433/sidearmstats/mbball", "other_site"],
    ["https://[::1]/sidearmstats/mbball", "other_site"],
    ["https://localhost/sidearmstats/mbball", "other_site"],
    ["https://postgres.railway.internal/sidearmstats/mbball", "other_site"],
  ])("refuses %s", (typed, code) => expect(parseAddress(typed)).toEqual({ ok: false, code }));
});

describe("reading the feed", () => {
  const with5 = (row: Record<string, string>) =>
    box({ home: { name: "Ashford Glen", score: 1, rows: [["05", "Kacper", "Przybylski", row]] } }).home.players[0].line;

  it("gives the score, the clock, and each line under the player's full name", () => {
    const got = box();
    expect(got).toMatchObject({ status: "live", period: "2nd half", clock: "12:34", dates: ["2026-12-11"], site: "ashfordglen.com" });
    expect([got.home.score, got.away.score]).toEqual([41, 38]);
    expect(got.home.players[1]).toMatchObject({ number: "05", name: "Kacper Przybylski", last: "Przybylski" });
    expect(lineText(got.home.players[1].line)).toBe("14 PTS, 5-9 FG, 2-4 3P, 2-6 FT, 6 REB, 3 AST, 2 STL, 0 BLK, 1 TO, 2 PF, 24 MIN");
  });

  it("everyone's listed, and one with no row has no numbers: not zeros, and not the season's or the leaders'", () => {
    expect(box().home.players[0]).toMatchObject({ last: "Nwachukwu", line: {} });
    const game = sidearmGame();
    delete (game.Stats.HomeTeam as Partial<typeof game.Stats.HomeTeam>).PlayerGroups;
    expect(readSidearm(game)!.home.players.map((p) => p.line)).toEqual([{}, {}]);
  });

  it("a number that's missing or in another form is left out", () => {
    const { Assists, ...rest } = line(14);
    expect(Assists).toBe("3");
    const got = with5({ ...rest, Steals: "", Blocks: "-", Tpam: "4-2", Minutes: "DNP" });
    expect(got).toEqual({ pts: "14", fg: "5-9", ft: "2-6", reb: "6", to: "1", pf: "2" });
    expect(box({ game: { HomeTeam: { Name: "Ashford Glen" } } }).home.score).toBeNull();
  });

  it("shows no scoring at all when the shots don't add up to the points", () => {
    expect(with5(line(14, { Points: "15" }))).toEqual({ reb: "6", ast: "3", stl: "2", blk: "0", to: "1", pf: "2", min: "24" });
  });

  it("a feed with no PersonIds still has each player once, with their numbers", () => {
    const game = sidearmGame();
    for (const team of [game.Stats.HomeTeam, game.Stats.VisitingTeam])
      for (const one of [...team.Players, ...team.PlayerGroups.Players.Values]) (one as { PersonId: string }).PersonId = "";
    const got = readSidearm(game)!;
    expect(got.home.players).toMatchObject([
      { last: "Nwachukwu", line: {} },
      { last: "Przybylski", line: { pts: "14" } },
    ]);
    expect(matchPlayers(got.home.players, falcons.players)).toMatchObject({ matched: 2, unmatched: [] });
    // A row that only shares the number is that row's player, not two.
    game.Stats.HomeTeam.PlayerGroups.Players.Values[0].Name = "K. SOMEONE";
    expect(readSidearm(game)!.home.players.map((p) => p.name)).toEqual(["Obinna Nwachukwu", "K. SOMEONE"]);
  });

  it("an evening game given in UTC is on the day it's played", () => {
    // 7 PM Central on the 11th.
    const evening = box({ game: { Date: "12/12/2026", DateUTC: "2026-12-12T01:00:00Z" } });
    expect(evening.dates).toEqual(["2026-12-11"]);
    expect(view(read(evening)).state).toBe("ok");
    expect(box({ game: { DateUTC: "2026-12-11T18:00:00" } }).dates).toEqual(["2026-12-11"]);
  });

  it("reads a row whose player isn't in the team's list by its own short name", () => {
    const game = sidearmGame();
    game.Stats.VisitingTeam.Players = [];
    expect(readSidearm(game)!.away.players).toMatchObject([{ number: "3", name: "T. HARGROVE", last: "HARGROVE", line: { pts: "13" } }]);
  });

  it("halves, quarters and overtime as the feed's own rules say, and no clock once it's over", () => {
    const quarters = { PeriodsRegulation: 4, Rules: { PeriodName: "Quarter" } };
    expect(box({ game: { ...quarters, Period: 3 } }).period).toBe("3rd quarter");
    expect(box({ game: { Period: 3 } }).period).toBe("OT");
    expect(box({ game: { ...quarters, Period: 6 } }).period).toBe("2OT");
    expect(box({ game: { IsComplete: true } })).toMatchObject({ status: "final", period: null, clock: null });
    expect(box({ game: { HasStarted: false } })).toMatchObject({ status: "before", clock: null });
  });

  it.each([null, [], "x", {}, { Game: {} }, { Game: { HomeTeam: { Name: "Ashford Glen" } } }])("isn't fooled by %j", (json) =>
    expect(readSidearm(json)).toBeNull(),
  );
});

describe("whose numbers they are", () => {
  it("the other team's game, same schools and same day, shows nothing", () => {
    const women: Row[] = [
      ["7", "Ana", "Someone", line(14)],
      ["8", "Bea", "Other", line(13)],
      ["9", "Cam", "Third", line(12)],
    ];
    const other = box({ home: { name: "Ashford Glen", score: 41, rows: women } });
    expect(view(read({ ...other, away: { ...other.away, players: other.home.players } }))).toMatchObject({ state: "none", why: "other_players" });
  });

  const feed = (number: string, name: string, last: string | null = null): FeedPlayer => ({ number, name, last, line: { pts: "2" } });

  it("05 is 5, but 0 and 00 are two players", () => {
    expect([sameJersey("05", "5"), sameJersey("0", "00"), sameJersey("0", "0"), sameJersey(null, "5")]).toEqual([true, false, true, false]);
  });

  it("needs the number and the last name", () => {
    const got = matchPlayers(
      [feed("05", "Przybylski, Kacper"), feed("11", "Isaiah Carter"), feed("0", "Obinna Nwachukwu"), feed("12", "Jaylen Pruitt")],
      falcons.players,
    );
    expect([...got.lines.keys()]).toEqual(["five", "carter"]);
    expect(got.unmatched.map((p) => p.name)).toEqual(["Obinna Nwachukwu", "Jaylen Pruitt"]);
  });

  it("two that fit one player are nobody", () => {
    expect(matchPlayers([feed("5", "A Przybylski"), feed("5", "B Przybylski")], falcons.players)).toMatchObject({ matched: 0 });
    const twins = [
      { id: "a", jersey: "5", last: "Moore" },
      { id: "b", jersey: "5", last: "Moore" },
    ];
    expect(matchPlayers([feed("5", "Declan Moore")], twins).matched).toBe(0);
  });

  it("finds our teams whichever is home in the feed, and refuses another game", () => {
    expect(orient(box(), falcons, comets)?.home.score).toBe(41);
    expect(orient(box(), comets, falcons)?.home.score).toBe(38);
    expect(orient(box({ away: { name: "Linden Grove", score: 3, rows: [] } }), falcons, comets)).toBeNull();
  });

  it("the last game the feed still shows isn't this one: another day, or no day at all", () => {
    expect(view().state).toBe("ok");
    const finished = box({ game: { IsComplete: true, Date: "12/01/2026" } });
    expect(view(read(finished))).toEqual({ state: "none", why: "other_game", showing: { away: "Kettle Creek", home: "Ashford Glen", date: "2026-12-01" } });
    expect(view(read(box({ game: { Date: "" } }))).state).toBe("none");
    expect(view(read(), null).state).toBe("none");
  });

  it("lists who has numbers but isn't surely ours, and gives lines only to our own players", () => {
    const rows: Row[] = [
      ["5", "Kacper", "Przybylski", line(14)],
      ["99", "Nobody", "Ofours", line(12)],
      ["98", "Onthe", "Bench", null],
    ];
    const got = view(read(box({ home: { name: "Ashford Glen", score: 41, rows } })));
    expect(Object.keys(got.lines).sort()).toEqual(["five", "three"]);
    expect(got.missing).toEqual(["#99 Nobody Ofours"]);
    expect(got.home.unmatched).toEqual(["#99 Nobody Ofours", "#98 Onthe Bench"]);
  });

  it("a player who hasn't come in has no line", () => {
    expect(hasPlayed({ pts: "0", fg: "0-0", min: "0" })).toBe(false);
    expect(hasPlayed({ pts: "0", pf: "1" })).toBe(true);
  });
});

describe("how old they are", () => {
  const names = { home: "Ashford Glen", away: "Kettle Creek" };
  it("says tonight only while they're fresh", () => {
    expect(lineLabel(view(), 5_000)).toBe("Tonight");
    expect(lineLabel(view(), 31_000)).toBe("31 sec ago");
    expect(lineLabel(view(), 125_000)).toBe("2 min ago");
    expect(lineLabel(view(read(box({ game: { IsComplete: true } }))), 9e6)).toBe("Final");
    expect(ago(3_720_000)).toBe("1 hr 2 min ago");
  });

  it("the bar says when they're old, why, and when the feed has stopped changing", () => {
    expect(barText(view(), names, 4_000, false)).toEqual({
      score: "Kettle Creek 38, Ashford Glen 41 · 2nd half, 12:34",
      note: "Updated 4 sec ago",
      warn: false,
    });
    expect(barText(view(read(box(), { problem: "timeout" })), names, 60_000, true)).toMatchObject({
      note: "Old numbers, from 1 min ago. SIDEARM didn't answer",
      warn: true,
    });
    expect(barText(view(read(box(), { changedAt: NOW - 240_000 })), names, 0, false)).toMatchObject({
      note: "Updated 0 sec ago · nothing new for 4 min",
      warn: true,
    });
    expect(barText({ state: "none", why: "other_game" }, names, 0, false).note).toContain("No live numbers are shown");
  });
});

describe("who may use it, and what's asked", () => {
  const user = { email: "Todd@Example.com", emailVerified: true };
  it("only a listed account with a proven email", () => {
    expect(mayUseLiveStats(user, {})).toBe(false);
    expect(mayUseLiveStats(user, { LIVE_STATS_ACCOUNTS: "a@example.com, todd@example.com" })).toBe(true);
    expect(mayUseLiveStats({ ...user, emailVerified: false }, { LIVE_STATS_ACCOUNTS: "todd@example.com" })).toBe(false);
    expect(mayUseLiveStats({ email: "", emailVerified: true }, { LIVE_STATS_ACCOUNTS: "," })).toBe(false);
    expect(mayUseLiveStats(null, { LIVE_STATS_ACCOUNTS: "todd@example.com" })).toBe(false);
  });

  it("only SIDEARM's own hosts", () => {
    const at = (SIDEARM_API_BASE_URL?: string, more = {}) => feedUrl("harborstate/mbball", { SIDEARM_API_BASE_URL, ...more })?.href ?? null;
    expect(at()).toBe("https://sidearmstats.com/harborstate/mbball/game.json?detail=full");
    expect(at("https://api.sidearmsports.com/v1/")).toBe("https://api.sidearmsports.com/v1/harborstate/mbball/game.json?detail=full");
    expect([at("https://evil-sidearmstats.com"), at("http://sidearmstats.com"), at("https://example.com")]).toEqual([null, null, null]);
    expect(at("http://127.0.0.1:4000", { RAILWAY_ENVIRONMENT_NAME: "production" })).toBeNull();
    expect(feedUrl("../mbball", {})).toBeNull();
  });

  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "100.64.0.1",
    "169.254.169.254",
    "172.20.0.1",
    "192.168.1.1",
    "0.0.0.0",
    "::1",
    "fd12::1",
    "fe80::1",
    "::ffff:10.0.0.1",
    "2002:a00:1::",
    "nope",
  ])("%s is not public", (address) => expect(isPublicAddress(address)).toBe(false));

  it("connects only when every address a name has is public", async () => {
    const look = (...found: string[]) =>
      new Promise((done) =>
        publicLookup((_host, _options, back) =>
          back(
            null,
            found.map((address) => ({ address, family: 4 })),
          ),
        )("x.com", {}, (error, address) => done(error ? error.code : address)),
      );
    expect(await look("8.8.8.8")).toBe("8.8.8.8");
    expect(await look("8.8.8.8", "127.0.0.1")).toBe("ENOTPUBLIC");
    expect(await look()).toBe("ENOTPUBLIC");
    // Without one, a real school's page came back 200 and empty.
    expect(HEADERS["User-Agent"]).toBeTruthy();
    await expect(readPublic(new URL("https://127.0.0.1/x"), { timeout: 100, max: 10 })).rejects.toThrow("refused");
    await expect(readPublic(new URL("http://harborstate.com/x"), { timeout: 100, max: 10 })).rejects.toThrow("refused");
  });

  it("the key goes in the header the settings name", () => {
    expect(keyHeader({})).toEqual({});
    expect(keyHeader({ SIDEARM_API_KEY: "k" })).toEqual({ "X-API-Key": "k" });
    expect(keyHeader({ SIDEARM_API_KEY: "k", SIDEARM_API_KEY_HEADER: "Authorization: Bearer" })).toEqual({ Authorization: "Bearer k" });
  });

  describe("asking", () => {
    const fetched = vi.fn();
    beforeEach(() => {
      forgetFeeds();
      fetched.mockReset();
      vi.stubGlobal("fetch", fetched);
      vi.spyOn(console, "warn").mockImplementation(() => undefined);
    });
    afterEach(() => {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });
    const good = () => new Response(JSON.stringify(sidearmGame()));

    it("asks once for every board that's open, and never follows a redirect", async () => {
      fetched.mockImplementation(async () => good());
      await Promise.all([readFeed("a/mbball", 0), readFeed("a/mbball", 10), readFeed("a/mbball", 7_000)]);
      expect(fetched).toHaveBeenCalledTimes(1);
      expect(fetched.mock.calls[0][1]).toMatchObject({ redirect: "manual", cache: "no-store" });
      await readFeed("a/mbball", 9_000);
      expect(fetched).toHaveBeenCalledTimes(2);
    });

    it("finds the feed behind a school's page, only if the feed names that school's site back, and never sends it the key", async () => {
      vi.stubEnv("SIDEARM_API_KEY", "made-up-key");
      const page = (html: string, status = 200) => ({ status, body: Buffer.from(html) });
      const asked = vi.spyOn(publicHost, "readPublic").mockResolvedValue(page('window.livestats_foldername = "ashfordglen";'));
      fetched.mockImplementation(async () => good());
      expect(await findFeed({ host: "www.ashfordglen.com", sport: "mbball" })).toEqual({ feed: "ashfordglen/mbball" });
      expect(asked.mock.calls[0][0].href).toBe("https://www.ashfordglen.com/sidearmstats/mbball/summary");
      expect(JSON.stringify(asked.mock.calls)).not.toContain("made-up-key");
      expect(fetched.mock.calls[0][1].headers).toMatchObject({ "X-API-Key": "made-up-key" });
      vi.unstubAllEnvs();
      expect(await findFeed({ host: "harborstate.com", sport: "mbball" })).toEqual({ problem: "no_feed" });
      asked.mockResolvedValue(page("", 301));
      expect(await findFeed({ host: "ashfordglen.com", sport: "mbball" })).toEqual({ problem: "no_feed" });
      asked.mockRejectedValue(Object.assign(new Error("x"), { code: "ENOTPUBLIC" }));
      expect(await findFeed({ host: "ashfordglen.com", sport: "mbball" })).toEqual({ problem: "no_feed" });
    });

    it("keeps the last good numbers, with why they're old", async () => {
      fetched.mockImplementationOnce(async () => good()).mockImplementation(async () => new Response("", { status: 503 }));
      const first = (await readFeed("a/mbball", 0)) as Read;
      const second = (await readFeed("a/mbball", 20_000)) as Read;
      expect(second).toMatchObject({ problem: "unreachable", readAt: first.readAt });
    });

    it.each([
      [404, "not_found"],
      [401, "refused"],
      [302, "unreachable"],
    ])("%i is %s", async (status, code) => {
      fetched.mockResolvedValue(new Response(null, { status }));
      expect(await readFeed("a/mbball", 0)).toBe(code);
    });

    it("a page that isn't the feed is unreadable, and the log holds a code only", async () => {
      fetched.mockResolvedValue(new Response("<html>Przybylski</html>"));
      expect(await readFeed("a/mbball", 0)).toBe("unreadable");
      expect(vi.mocked(console.warn).mock.calls).toEqual([["[StatCast] Live stats not read (unreadable)."]]);
    });
  });
});
