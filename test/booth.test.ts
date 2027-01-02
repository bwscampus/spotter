import { describe, expect, it, vi } from "vitest";
import { boothLines, markName, nowHere, openBoothLink, RECONNECT_MS, type EventSourceLike, type Here, type LinkDeps } from "@/lib/booth/client";
import { emailFor, joinedLine, matchupOf, schoolsOf, whenOf, type InviteGame } from "@/lib/booth/invite";
import { inSentence, keepLabel, whose } from "@/lib/booth/names";
import { nameOr, readBoothMessage, type BoothMessage } from "@/lib/booth/wire";
import { preGameEmail } from "@/lib/email/gameEmails";
import { hostName, inviteEmail, inviteLine } from "@/lib/email/inviteEmail";
import { duePartnerEmails, type PartnerGame } from "@/lib/email/schedule";
import { nextScheduled, type GameRow } from "@/lib/games";
import { isLinkToken, joinUrl, LINK_TOKEN_LENGTH, linkToken, tokenHash } from "@/lib/server/booth/link";
import { partnerBoardHref } from "@/lib/startGame";

// The booth-partner invite (SPEC, Booth Partner Invite; Jed, Dec 6): the
// link, the relay's messages, the laptop's link to its booth, the words the
// Invite and Join pages and the emails use, and when a partner's 90-minute
// email is due. The database half is test/db/booth.test.ts.

const GAME = "6f1d2a4e-8b3c-4d5e-9f60-718293a4b5c6";
const OTHER = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const SECRET = "test-secret-that-is-long-enough-for-hmac";

describe("the game's link", () => {
  it("is 32 base64url characters, the same every time for the same game and version", () => {
    const token = linkToken(GAME, 1, SECRET);
    expect(token).toHaveLength(LINK_TOKEN_LENGTH);
    expect(isLinkToken(token)).toBe(true);
    expect(linkToken(GAME, 1, SECRET)).toBe(token);
    expect(linkToken(GAME.toUpperCase(), 1, SECRET)).toBe(token);
  });

  it("changes with a new link, another game or another secret", () => {
    const token = linkToken(GAME, 1, SECRET);
    expect(linkToken(GAME, 2, SECRET)).not.toBe(token);
    expect(linkToken(OTHER, 1, SECRET)).not.toBe(token);
    expect(linkToken(GAME, 1, `${SECRET}x`)).not.toBe(token);
  });

  it("can't be made without the secret", () => {
    expect(() => linkToken(GAME, 1, "")).toThrow(/BETTER_AUTH_SECRET/);
    expect(() => linkToken(GAME, 1, "  ")).toThrow(/BETTER_AUTH_SECRET/);
  });

  it("is stored only as its SHA-256, and anything else in the address isn't a token", () => {
    const token = linkToken(GAME, 1, SECRET);
    expect(tokenHash(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(tokenHash(token)).not.toContain(token);
    for (const bad of ["", "abc", `${token}x`, token.slice(1), `${token.slice(0, 31)}!`, null, 42]) expect(isLinkToken(bad)).toBe(false);
  });

  it("opens at /join/<token> on the site", () => {
    expect(joinUrl("https://test.thestatcast.com", "a".repeat(32))).toBe(`https://test.thestatcast.com/join/${"a".repeat(32)}`);
  });
});

describe("the relay's messages", () => {
  const PLAYER = "11111111-2222-4333-8444-555555555555";

  it("reads each kind it sends", () => {
    const messages: BoothMessage[] = [
      { type: "hello", here: ["Dana Reyes", "Lee Park"], on: ["Lee Park"] },
      { type: "open", playerId: PLAYER, by: "Sam" },
      { type: "joined", name: "Sam Ortiz" },
      { type: "left", name: "Sam Ortiz" },
      { type: "mic", name: "Sam Ortiz", on: true },
      { type: "said", ids: ["0a1b2c3d4e5", "zzzzzzzzzzz"], past: true, ask: false },
      { type: "ended", by: "Dana Reyes" },
      { type: "removed", by: "Dana Reyes" },
    ];
    for (const message of messages) expect(readBoothMessage(JSON.stringify(message))).toEqual(message);
  });

  it("drops anything else: not JSON, an unknown kind, a player id that isn't one, a missing name", () => {
    for (const data of [
      "not json",
      "null",
      JSON.stringify({ type: "chat", text: "hi" }),
      JSON.stringify({ type: "open", playerId: "Robert'); drop table", by: "Sam" }),
      JSON.stringify({ type: "open", playerId: PLAYER }),
      JSON.stringify({ type: "mic", name: "Sam" }),
      JSON.stringify({ type: "said", ids: ["Bell leads the league"] }),
      JSON.stringify({ type: "said", ids: [12345678901] }),
      JSON.stringify({ type: "said", ids: Array.from({ length: 401 }, () => "0a1b2c3d4e5") }),
      JSON.stringify({ type: "said", text: "averaging 18 a game" }),
      JSON.stringify({ type: "joined", name: "" }),
      JSON.stringify({ type: "hello", here: [1] }),
      JSON.stringify({ type: "ended", by: "x".repeat(201) }),
    ]) {
      expect(readBoothMessage(data), data).toBeNull();
    }
  });

  it("names someone with no name by the fallback", () => {
    expect(nameOr("  Sam  ", "Your booth partner")).toBe("Sam");
    expect(nameOr("", "Your booth partner")).toBe("Your booth partner");
    expect(nameOr(null, "Your booth partner")).toBe("Your booth partner");
  });
});

class FakeSource implements EventSourceLike {
  readyState = 0;
  onopen: ((event: unknown) => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  closed = false;
  readonly url: string;
  constructor(url: string) {
    this.url = url;
  }
  close() {
    this.closed = true;
    this.readyState = 2;
  }
  say(message: object) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
}

function fakeDeps() {
  const sources: FakeSource[] = [];
  const posts: { url: string; body: unknown }[] = [];
  const timers: { run: () => void; ms: number; cleared: boolean }[] = [];
  const deps: LinkDeps = {
    open: (url) => {
      const source = new FakeSource(url);
      sources.push(source);
      return source;
    },
    post: async (url, body) => {
      posts.push({ url, body: JSON.parse(body) });
    },
    setTimer: (run, ms) => {
      const timer = { run, ms, cleared: false };
      timers.push(timer);
      return timer;
    },
    clearTimer: (timer) => {
      (timer as { cleared: boolean }).cleared = true;
    },
  };
  const runTimers = () => {
    for (const timer of timers.splice(0)) if (!timer.cleared) timer.run();
  };
  return { deps, sources, posts, timers, runTimers };
}

describe("the laptop's link to its booth", () => {
  const A = "11111111-2222-4333-8444-555555555555";
  const B = "22222222-2222-4333-8444-555555555555";

  it("listens on the game's events and hands each message on", () => {
    const { deps, sources } = fakeDeps();
    const onMessage = vi.fn();
    openBoothLink(GAME, onMessage, deps);
    expect(sources[0].url).toBe(`/api/booth/${GAME}/events`);
    sources[0].say({ type: "open", playerId: A, by: "Sam" });
    sources[0].say({ type: "chat" });
    expect(onMessage).toHaveBeenCalledTimes(1);
    expect(onMessage).toHaveBeenCalledWith({ type: "open", playerId: A, by: "Sam" });
  });

  it("sends this laptop's opens together, once per tick, without repeats", () => {
    const { deps, posts, runTimers } = fakeDeps();
    const link = openBoothLink(GAME, () => undefined, deps);
    link.send([A]);
    link.send([B, A]);
    expect(posts).toEqual([]);
    runTimers();
    expect(posts).toEqual([{ url: `/api/booth/${GAME}/opens`, body: { playerIds: [A, B] } }]);
    link.send([]);
    runTimers();
    expect(posts).toHaveLength(1);
  });

  it("sends what was said as ids, asks for what it missed, and tries again when a send fails", async () => {
    const { deps, posts, runTimers, timers } = fakeDeps();
    const link = openBoothLink(GAME, () => undefined, deps);
    link.said([]);
    expect(posts).toEqual([]);
    link.said(["0a1b2c3d4e5"]);
    link.said([], { past: true, ask: true });
    expect(posts).toEqual([
      { url: `/api/booth/${GAME}/said`, body: { ids: ["0a1b2c3d4e5"], past: false, ask: false } },
      { url: `/api/booth/${GAME}/said`, body: { ids: [], past: true, ask: true } },
    ]);
    posts.length = 0;
    const works = deps.post;
    deps.post = async () => ({ ok: false });
    link.said(["zzzzzzzzzzz"]);
    await vi.waitFor(() => expect(timers).toHaveLength(1));
    deps.post = works;
    runTimers();
    // Late now: it may have been clicked back there since.
    expect(posts).toEqual([{ url: `/api/booth/${GAME}/said`, body: { ids: ["zzzzzzzzzzz"], past: true, ask: false } }]);
    link.close();
    link.said(["zzzzzzzzzzz"]);
    expect(posts).toHaveLength(1);
  });

  it("stops for good when the game ends or this partner is removed: no reconnect, nothing sent", () => {
    for (const type of ["ended", "removed"]) {
      const { deps, sources, posts, timers, runTimers } = fakeDeps();
      const onMessage = vi.fn();
      const link = openBoothLink(GAME, onMessage, deps);
      sources[0].say({ type, by: "Dana Reyes" });
      expect(onMessage).toHaveBeenCalledWith({ type, by: "Dana Reyes" });
      expect(sources[0].closed).toBe(true);
      sources[0].onerror?.({});
      link.send([A]);
      runTimers();
      expect(timers).toEqual([]);
      expect(posts).toEqual([]);
      expect(sources).toHaveLength(1);
    }
  });

  it("opens again, slower and slower, after the browser gives up; a working connection starts over", () => {
    const { deps, sources, timers, runTimers } = fakeDeps();
    openBoothLink(GAME, () => undefined, deps);
    // The browser still retrying by itself: leave it.
    sources[0].onerror?.({});
    expect(timers).toEqual([]);
    for (let i = 0; i < RECONNECT_MS.length + 1; i += 1) {
      const source = sources.at(-1)!;
      source.readyState = 2;
      source.onerror?.({});
      expect(timers[0].ms).toBe(RECONNECT_MS[Math.min(i, RECONNECT_MS.length - 1)]);
      runTimers();
    }
    sources.at(-1)!.onopen?.({});
    sources.at(-1)!.readyState = 2;
    sources.at(-1)!.onerror?.({});
    expect(timers[0].ms).toBe(RECONNECT_MS[0]);
  });

  it("close stops listening, the pending send and any reconnect", () => {
    const { deps, sources, posts, timers, runTimers } = fakeDeps();
    const link = openBoothLink(GAME, () => undefined, deps);
    link.send([A]);
    link.close();
    expect(sources[0].closed).toBe(true);
    expect(timers.every((timer) => timer.cleared)).toBe(true);
    runTimers();
    expect(posts).toEqual([]);
  });

  it("names the partner on the mark by their first name, or 'your partner'", () => {
    expect(markName("Sam Ortiz")).toBe("Sam");
    expect(markName("  Dana  ")).toBe("Dana");
    expect(markName("Your booth partner")).toBe("your booth partner");
    expect(markName("")).toBe("your partner");
  });

  it("says who's here and what each of their mics is really doing (Jed, Dec 30)", () => {
    const after = (...messages: BoothMessage[]) => messages.reduce(nowHere, new Map() as Here);
    const hello: BoothMessage = { type: "hello", here: ["Lee Park", "Dana Reyes"], on: ["Dana Reyes"] };
    expect(boothLines(after())).toEqual([]);
    // The host leads on a partner's board.
    expect(boothLines(after(hello), "Dana Reyes")).toEqual([
      { line: "With Dana Reyes, mic on", on: true },
      { line: "Lee Park joined, mic off", on: false },
    ]);
    const sam = after({ type: "joined", name: "Sam Ortiz" });
    expect(boothLines(sam)).toEqual([{ line: "Sam Ortiz joined, mic off", on: false }]);
    const on = nowHere(sam, { type: "mic", name: "Sam Ortiz", on: true });
    expect(boothLines(on)).toEqual([{ line: "Sam Ortiz joined, mic on", on: true }]);
    expect(boothLines(nowHere(on, { type: "mic", name: "Sam Ortiz", on: false }))[0].on).toBe(false);
    expect(boothLines(nowHere(on, { type: "left", name: "Sam Ortiz" }))).toEqual([]);
    // A tile opening says nothing about who's here, and a new stream starts over.
    expect(nowHere(on, { type: "open", playerId: "11111111-2222-4333-8444-555555555555", by: "Sam Ortiz" })).toEqual(on);
    expect(boothLines(nowHere(on, { type: "hello", here: [], on: [] }))).toEqual([]);
  });

  it("counts two people who share a name", () => {
    const two = nowHere(new Map(), { type: "hello", here: ["Sam", "Sam"], on: ["Sam"] });
    const one = nowHere(two, { type: "left", name: "Sam" });
    expect(boothLines(one)).toEqual([{ line: "Sam joined, mic on", on: true }]);
  });
});

describe("the invite's words", () => {
  const game: InviteGame = {
    home: "Ashford Glen Falcons",
    away: "Kettle Creek Comets",
    homeSchool: "Ashford Glen",
    awaySchool: "Kettle Creek",
    neutral: false,
    startsAt: new Date("2026-12-12T01:00:00Z"),
    timeZone: "America/Chicago",
    host: "Dana Reyes",
  };

  it("names the game and its time in the game's own zone", () => {
    expect(matchupOf(game)).toBe("Kettle Creek Comets at Ashford Glen Falcons");
    expect(matchupOf({ ...game, neutral: true })).toBe("Ashford Glen Falcons vs. Kettle Creek Comets");
    expect(schoolsOf(game)).toBe("Kettle Creek at Ashford Glen");
    expect(whenOf(game)).toBe("Friday, December 11, 7:00 PM");
    expect(whenOf({ startsAt: null, timeZone: null })).toBe("Today");
  });

  it("names the host by their profile name, never their email, or 'Your booth partner'", () => {
    expect(hostName("Dana Reyes")).toBe("Dana Reyes");
    expect(hostName("  ")).toBe("Your booth partner");
    expect(hostName(null)).toBe("Your booth partner");
    const words = {
      host: "Dana Reyes",
      game: { home: "Ashford Glen", away: "Kettle Creek", neutral: false, startsAt: game.startsAt!, timeZone: "America/Chicago" },
    };
    expect(inviteLine(words)).toBe("Dana Reyes invited you to call Kettle Creek at Ashford Glen, Friday, December 11, 7:00 PM, with your own mic.");
    expect(inviteLine({ ...words, host: null })).toMatch(/^Your booth partner invited you/);
  });

  it("the email has the link as its one button, and says who asked for it", () => {
    const url = `https://test.thestatcast.com/join/${"b".repeat(32)}`;
    const email = emailFor(game, url, true);
    expect(email.subject).toBe("Dana Reyes invited you to call Kettle Creek at Ashford Glen");
    expect(email.html).toContain(url);
    expect(email.text).toContain(url);
    expect(email.text).toContain("Questions? Reply to this email.");
    expect(email.text).toContain("Dana Reyes asked StatCast to send you this.");
    expect(inviteEmail({ host: null, game: { ...game, home: "A", away: "B", startsAt: game.startsAt! } as never }, url, false).text).not.toContain("Reply");
  });

  it("says when each partner joined, in the game's zone", () => {
    const now = new Date("2026-12-10T18:00:00Z");
    expect(joinedLine(new Date("2026-12-10T15:40:00Z"), game, now)).toBe("Joined today at 9:40 AM");
    expect(joinedLine(new Date("2026-12-08T22:12:00Z"), game, now)).toBe("Joined Tuesday at 4:12 PM");
    expect(joinedLine(new Date("2026-11-20T02:05:00Z"), game, now)).toBe("Joined November 19 at 8:05 PM");
  });
});

describe("a partner's 90-minute email", () => {
  const START = new Date("2026-12-12T01:00:00Z"); // 7:00 PM Central, December 11
  const partnerGame = (over: Partial<PartnerGame> = {}): PartnerGame => ({
    id: GAME,
    partnerId: "partner-1",
    startsAt: START,
    timeZone: "America/Chicago",
    joinedAt: new Date("2026-12-10T12:00:00Z"),
    ...over,
  });
  const minutesBefore = (minutes: number) => new Date(START.getTime() - minutes * 60_000);

  it("is due from 90 minutes before the game until it starts, keyed apart from the partner's own games", () => {
    expect(duePartnerEmails([partnerGame()], minutesBefore(91))).toEqual([]);
    expect(duePartnerEmails([partnerGame()], minutesBefore(90))).toEqual([{ partnerId: "partner-1", key: "partner-2026-12-11", games: [partnerGame()] }]);
    expect(duePartnerEmails([partnerGame()], minutesBefore(1))).toHaveLength(1);
    expect(duePartnerEmails([partnerGame()], START)).toEqual([]);
  });

  it("only when they joined at least 90 minutes before the start", () => {
    expect(duePartnerEmails([partnerGame({ joinedAt: minutesBefore(89) })], minutesBefore(30))).toEqual([]);
    expect(duePartnerEmails([partnerGame({ joinedAt: minutesBefore(90) })], minutesBefore(30))).toHaveLength(1);
  });

  it("one email for the day, before its first game", () => {
    const later = partnerGame({ id: OTHER, startsAt: new Date(START.getTime() + 2 * 3_600_000) });
    const due = duePartnerEmails([later, partnerGame()], minutesBefore(60));
    expect(due).toHaveLength(1);
    expect(due[0].games.map((game) => game.id)).toEqual([GAME, OTHER]);
    expect(duePartnerEmails([later, partnerGame()], new Date(START.getTime() + 60 * 60_000))).toEqual([]);
  });

  it("its button opens the partner's own board", () => {
    const email = preGameEmail(
      [{ id: GAME, home: "Ashford Glen", away: "Kettle Creek", neutral: false, startsAt: START, timeZone: "America/Chicago" }],
      { appUrl: "https://test.thestatcast.com", unsubscribe: "https://test.thestatcast.com/u/x", replies: false },
      partnerBoardHref,
    );
    expect(email.html).toContain(`https://test.thestatcast.com/games/booth/${GAME}/live`);
    expect(email.html).not.toContain("test-board");
  });
});

describe("the recap's 'Invite a partner for next game'", () => {
  const row = (id: string, kind: GameRow["kind"], startsAt: string | null): GameRow => ({
    id,
    kind,
    startsAt,
    gameDate: null,
    home: { id: null, name: "A" },
    away: { id: null, name: "B" },
    neutral: false,
    partner: false,
    reminders: true,
    finalScore: null,
  });
  const NOW = Date.parse("2026-12-10T12:00:00Z");

  it("goes to the soonest scheduled game still to come", () => {
    const games = [
      row("past", "scheduled", "2026-12-09T01:00:00Z"),
      row("later", "scheduled", "2026-12-20T01:00:00Z"),
      row("soon", "scheduled", "2026-12-12T01:00:00Z"),
      row("done", "completed", "2026-12-11T01:00:00Z"),
    ];
    expect(nextScheduled(games, NOW)?.id).toBe("soon");
  });

  it("is null with nothing scheduled ahead", () => {
    expect(nextScheduled([row("past", "scheduled", "2026-12-09T01:00:00Z"), row("live", "live", "2026-12-11T01:00:00Z")], NOW)).toBeNull();
  });
});

describe("someone who gave no name", () => {
  it("still reads as a sentence on the Join and Invite pages", () => {
    expect(whose("Dana Reyes")).toBe("Dana’s");
    expect(whose("Your booth partner")).toBe("theirs");
    expect(inSentence("Dana Reyes")).toBe("Dana Reyes");
    expect(inSentence("Your booth partner")).toBe("your booth partner");
    expect(keepLabel("Sam Ortiz")).toBe("Keep Sam");
    expect(keepLabel("Your partner")).toBe("Keep them");
    const here: Here = new Map([["Your booth partner", { count: 1, on: 0 }]]);
    expect(boothLines(here, "Your booth partner")).toEqual([{ line: "With your booth partner, mic off", on: false }]);
  });
});
