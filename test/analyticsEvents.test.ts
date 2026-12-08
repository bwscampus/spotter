import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  BROWSER_EVENTS,
  EVENT_NAMES,
  MAX_VISITOR_EVENTS_PER_REQUEST,
  MAX_EVENTS_PER_REQUEST,
  VISITOR_EVENTS,
  isLocalHost,
  parseBatch,
  sanitizeProps,
  visitSource,
} from "@/lib/analytics/events";
import { secondsSince } from "@/components/onboarding/uploadTeam";
import { BATCH_DELAY_MS, MAX_BATCH_SIZE, createEventQueue, type QueueDeps } from "@/lib/analytics/track";
import { appVersion, eventEnv } from "@/lib/server/repo/events";

// The analytics vocabulary and its privacy filter (SPEC, Usage Analytics; TECH_RULES 4).
// Every name here is made up.

const SESSION = "0b8f9f5e-7c1d-4f7a-9d3e-2a1b3c4d5e6f";
const GAME = "d6a4c3b2-1e0f-4a9b-8c7d-6e5f4a3b2c1d";
const NOW = new Date("2026-12-12T02:00:00.000Z");

describe("EVENT_NAMES", () => {
  it("matches the app_events check exactly, as the newest migration defines it", () => {
    const dir = join(__dirname, "..", "db", "migrations");
    const blocks = readdirSync(dir)
      .filter((file) => file.endsWith(".sql"))
      .sort()
      .flatMap((file) => [...readFileSync(join(dir, file), "utf8").matchAll(/check \(\s*name in \(([\s\S]*?)\)\s*\)/g)]);
    const inSql = [...blocks.at(-1)![1].matchAll(/'([^']+)'/g)].map((m) => m[1]).sort();
    expect(inSql).toEqual([...EVENT_NAMES].sort());
  });

  it("lets a visitor record only the six signed-out events, the same six the database allows without an account", () => {
    expect([...VISITOR_EVENTS]).toEqual(["home_viewed", "demo_tried", "send_to_laptop_clicked", "signup_started", "join_viewed", "code_entered"]);
    const sql = readFileSync(join(__dirname, "..", "db", "migrations", "0058_founding_announcer_codes.sql"), "utf8");
    const visitor = sql.match(/owner_id is not null or name in \(([^)]*)\)/)![1];
    expect([...visitor.matchAll(/'([^']+)'/g)].map((m) => m[1])).toEqual([...VISITOR_EVENTS]);
  });

  it("keeps the live board's events off the browser: tiles are counted at End game", () => {
    expect(BROWSER_EVENTS).not.toContain("tile_opened");
    expect(BROWSER_EVENTS).not.toContain("tile_closed_fast");
  });
});

describe("sanitizeProps", () => {
  it("keeps counts, flags and a declared code", () => {
    expect(sanitizeProps("game_started", { sport: "basketball", how: "spot", players: 24, first: true })).toEqual({
      sport: "basketball",
      how: "spot",
      players: 24,
      first: true,
    });
  });

  it("drops a string that isn't one of that key's declared codes: a surname in lowercase looks like a code", () => {
    expect(sanitizeProps("game_started", { sport: "okonkwo", school: "basketball" })).toEqual({});
    expect(sanitizeProps("how_heard_answered", { heard: "search", which: "duckduckgo" })).toEqual({ heard: "search" });
  });

  it("drops roster text, objects, arrays, null and not-a-number", () => {
    expect(
      sanitizeProps("board_built", {
        text: "4 Okonkwo G 12, 22 Quintanilla F 11",
        players: [{ last_name: "Okonkwo" }] as never,
        team: { school: "Harbor Point" } as never,
        a: null,
        b: Number.NaN,
        count: 12,
      }),
    ).toEqual({ count: 12 });
  });

  it("drops keys that aren't short snake_case codes, and rounds numbers", () => {
    expect(sanitizeProps("game_ended", { "Okonkwo #4": 1, CamelCase: 1, minutes: 92.123456 })).toEqual({ minutes: 92.123 });
  });

  it("returns nothing for props that aren't an object", () => {
    expect(sanitizeProps("game_ended", "Okonkwo")).toEqual({});
    expect(sanitizeProps("game_ended", [1, 2])).toEqual({});
  });
});

describe("parseBatch", () => {
  const event = (overrides: Record<string, unknown> = {}) => ({
    name: "board_printed",
    at: "2026-12-12T01:59:50.000Z",
    game_id: null,
    props: { kind: "classic" },
    ...overrides,
  });

  it("accepts a signed-in batch of browser events", () => {
    expect(parseBatch({ session_id: SESSION, events: [event({ game_id: GAME })] }, NOW, true)).toEqual({
      sessionId: SESSION,
      events: [{ name: "board_printed", at: "2026-12-12T01:59:50.000Z", game_id: GAME, props: { kind: "classic" } }],
    });
  });

  it("refuses a batch with no session id or no events", () => {
    expect(parseBatch({ events: [] }, NOW, true)).toBeNull();
    expect(parseBatch({ session_id: "tab-1", events: [] }, NOW, true)).toBeNull();
    expect(parseBatch("nope", NOW, true)).toBeNull();
  });

  it("drops events the browser may not send: the server records those itself", () => {
    const parsed = parseBatch({ session_id: SESSION, events: [event({ name: "game_started" }), event({ name: "signup_completed" }), event()] }, NOW, true);
    expect(parsed?.events.map((e) => e.name)).toEqual(["board_printed"]);
  });

  it("keeps only the four visitor events from a visitor, with no game", () => {
    const parsed = parseBatch(
      { session_id: SESSION, events: [event(), event({ name: "home_viewed", game_id: GAME, props: { device: "phone" } }), event({ name: "demo_tried" })] },
      NOW,
      false,
    );
    expect(parsed?.events).toEqual([
      { name: "home_viewed", at: "2026-12-12T01:59:50.000Z", game_id: null, props: { device: "phone" } },
      { name: "demo_tried", at: "2026-12-12T01:59:50.000Z", game_id: null, props: {} },
    ]);
  });

  it("filters props again, whatever the browser sent", () => {
    const parsed = parseBatch({ session_id: SESSION, events: [event({ props: { kind: "classic", team: "harbor point" } })] }, NOW, true);
    expect(parsed?.events[0].props).toEqual({ kind: "classic" });
  });

  it("replaces an implausible time with the server's clock", () => {
    const parsed = parseBatch(
      { session_id: SESSION, events: [event({ at: "1999-01-01T00:00:00Z" }), event({ at: "2030-01-01T00:00:00Z" }), event({ at: 7 })] },
      NOW,
      true,
    );
    expect(parsed?.events.map((e) => e.at)).toEqual([NOW.toISOString(), NOW.toISOString(), NOW.toISOString()]);
  });

  it("takes at most MAX_EVENTS_PER_REQUEST events", () => {
    const events = Array.from({ length: MAX_EVENTS_PER_REQUEST + 10 }, () => event());
    expect(parseBatch({ session_id: SESSION, events }, NOW, true)?.events).toHaveLength(MAX_EVENTS_PER_REQUEST);
  });

  it("takes far fewer from a visitor who isn't signed in, so one script can't fill the day's visitor cap", () => {
    const events = Array.from({ length: MAX_EVENTS_PER_REQUEST }, () => event({ name: "home_viewed" }));
    expect(parseBatch({ session_id: SESSION, events }, NOW, false)?.events).toHaveLength(MAX_VISITOR_EVENTS_PER_REQUEST);
  });
});

describe("isLocalHost", () => {
  it("knows a development machine, port or no port", () => {
    for (const host of ["localhost", "localhost:3000", "127.0.0.1:3000", "[::1]:3000", "0.0.0.0", "jeds-mac.local:3000", "app.localhost", "statcast.test"]) {
      expect(isLocalHost(host), host).toBe(true);
    }
  });

  it("lets the real sites through", () => {
    for (const host of ["thestatcast.com", "test.thestatcast.com", "localhost.example.com"]) expect(isLocalHost(host), host).toBe(false);
    expect(isLocalHost(null)).toBe(false);
  });
});

describe("eventEnv and appVersion", () => {
  it("keeps production's and testrun2's events, and none from a laptop unless the e2e asks", () => {
    expect(eventEnv({ RAILWAY_ENVIRONMENT_NAME: "production" })).toBe("production");
    expect(eventEnv({ RAILWAY_ENVIRONMENT_NAME: "testrun2" })).toBe("preview");
    expect(eventEnv({})).toBeNull();
    expect(eventEnv({ RECORD_EVENTS: "1" })).toBe("preview");
  });

  it("stamps the commit Railway built, or unknown", () => {
    expect(appVersion({ RAILWAY_GIT_COMMIT_SHA: "3F19D2D0123456789abcdef" })).toBe("3f19d2d01234");
    expect(appVersion({ RAILWAY_GIT_COMMIT_SHA: "<script>" })).toBe("unknown");
    expect(appVersion({})).toBe("unknown");
  });
});

describe("the browser queue", () => {
  function setup(local = false) {
    const sent: { events: { name: string }[]; keepalive: boolean }[] = [];
    const timers: (() => void)[] = [];
    const deps: QueueDeps = {
      send: (batch, { keepalive }) => sent.push({ events: batch.events, keepalive }),
      delay: (fn, ms) => {
        expect(ms).toBe(BATCH_DELAY_MS);
        timers.push(fn);
      },
      idle: (fn) => fn(),
      now: () => NOW,
      sessionId: () => SESSION,
      isLocal: () => local,
    };
    return { queue: createEventQueue(deps), sent, timers };
  }

  it("does no I/O on track: one batch leaves after the delay", () => {
    const { queue, sent, timers } = setup();
    queue.track("demo_tried");
    queue.track("home_viewed", { device: "laptop" });
    expect(sent).toEqual([]);
    expect(timers).toHaveLength(1);
    timers[0]();
    expect(sent).toHaveLength(1);
    expect(sent[0].events.map((e) => e.name)).toEqual(["demo_tried", "home_viewed"]);
  });

  it("sends in batches of MAX_BATCH_SIZE, with keepalive when the page goes away", () => {
    const { queue, sent } = setup();
    for (let i = 0; i < MAX_BATCH_SIZE + 3; i++) queue.track("board_printed");
    queue.flush({ keepalive: true });
    expect(sent.map((s) => [s.events.length, s.keepalive])).toEqual([
      [MAX_BATCH_SIZE, true],
      [3, true],
    ]);
  });

  it("records nothing on a development machine, and nothing the browser may not send", () => {
    const local = setup(true);
    local.queue.track("demo_tried");
    expect(local.queue.pending()).toBe(0);
    const { queue } = setup();
    queue.track("game_started");
    expect(queue.pending()).toBe(0);
  });
});

describe("visitSource (home_viewed's source)", () => {
  const OWN = "thestatcast.com";
  it("names where a visit came from as one code", () => {
    expect(visitSource("", "", OWN)).toBe("direct");
    expect(visitSource("https://thestatcast.com/about", "", OWN)).toBe("direct");
    expect(visitSource("https://www.google.com/", "", OWN)).toBe("search");
    expect(visitSource("https://duckduckgo.com/", "", OWN)).toBe("search");
    expect(visitSource("https://www.tiktok.com/", "", OWN)).toBe("social");
    expect(visitSource("https://t.co/abc", "", OWN)).toBe("social");
    expect(visitSource("https://chatgpt.com/", "", OWN)).toBe("ai");
    expect(visitSource("https://claude.ai/", "", OWN)).toBe("ai");
    expect(visitSource("https://gemini.google.com/app", "", OWN)).toBe("ai");
    expect(visitSource("https://copilot.microsoft.com/", "", OWN)).toBe("ai");
    expect(visitSource("https://www.maxpreps.com/team", "", OWN)).toBe("link");
    expect(visitSource("https://www.google.com/", "?utm_source=newsletter", OWN)).toBe("campaign");
    expect(visitSource("not a url", "", OWN)).toBe("direct");
  });

  it("is a code home_viewed may carry", () => {
    for (const source of ["direct", "search", "social", "ai", "link", "campaign"]) {
      expect(sanitizeProps("home_viewed", { source })).toEqual({ source });
    }
    expect(sanitizeProps("home_viewed", { source: "www.google.com" })).toEqual({});
  });
});

describe("secondsSince (board_built's seconds)", () => {
  it("whole seconds from the drop, or nothing without one", () => {
    expect(secondsSince(1_000, 13_400)).toBe(12);
    expect(secondsSince(5_000, 4_000)).toBe(0);
    expect(secondsSince(undefined)).toBeNull();
  });
});
