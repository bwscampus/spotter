import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CODE_COOKIE, CODE_WORDS, normalizeCode } from "@/lib/founding";
import { cleanDropDate, cleanVenue, codeStats } from "@/lib/codesAdmin";
import { adminEmails, isCodesAdmin } from "@/lib/server/adminEmails";
import { codeFromCookieHeader, packCode, unpackCode } from "@/lib/server/promoCookie";
import { LIMITS, resetRateLimits, takeToken } from "@/lib/server/rateLimit";
import { EVENT_NAMES, sanitizeProps } from "@/lib/analytics/events";

// Founding Announcer card codes (Jed, Dec 7): the pure rules. The database half is test/db/founding.test.ts.

describe("normalizeCode", () => {
  it.each([
    ["SC-2774", "SC-2774"],
    ["sc-2774", "SC-2774"],
    ["sc2774", "SC-2774"],
    ["SC 2774", "SC-2774"],
    ["  sc  2774  ", "SC-2774"],
    ["2774", "SC-2774"],
    [" 2774 ", "SC-2774"],
    ["s c - 2 7 7 4", "SC-2774"],
    ["SC–2774", "SC-2774"],
    ["SC—2774", "SC-2774"],
    ["ＳＣ－２７７４", "SC-2774"],
    // Copied from an email or a photo of the card, or read off it in a hurry.
    ["#2774", "SC-2774"],
    ["SC:2774", "SC-2774"],
    ["SC/2774.", "SC-2774"],
    ["\u201cSC-2774\u201d", "SC-2774"],
    ["SC\u200b-2774", "SC-2774"],
    ["Code: SC-2774", "SC-2774"],
    ["SC-2O15", "SC-2015"],
    ["sc 2ol5", "SC-2015"],
    ["SC-20I5", "SC-2015"],
  ])("reads %j as %s", (typed, code) => {
    expect(normalizeCode(typed)).toBe(code);
  });

  it.each(["", "   ", "277", "27745", "SC-27", "SC-ABCD", "XX-2774", "SC--2774x", "2774; drop table promo_codes", "a".repeat(500)])("refuses %j", (typed) => {
    expect(normalizeCode(typed)).toBeNull();
  });
});

describe("the words", () => {
  it("never say how many codes exist", () => {
    for (const line of Object.values(CODE_WORDS)) expect(line).not.toMatch(/\d/);
  });
  it("answer a made-up code and an undated one with the same line", () => {
    expect(CODE_WORDS.unknown).toBe("We don't recognize that code");
    expect(CODE_WORDS.used).toBe("That code has already been used");
  });
});

describe("the saved code's cookie", () => {
  beforeEach(() => vi.stubEnv("BETTER_AUTH_SECRET", "cookie-test-secret-long-enough-for-hmac"));
  afterEach(() => vi.unstubAllEnvs());

  it("round-trips a code and refuses an altered or foreign one", () => {
    const value = packCode("SC-2774");
    expect(unpackCode(value)).toBe("SC-2774");
    expect(unpackCode(value.replace("2774", "8603"))).toBeNull();
    expect(unpackCode("SC-2774.not-a-signature")).toBeNull();
    expect(unpackCode("SC-2774")).toBeNull();
    expect(unpackCode(null)).toBeNull();
    expect(unpackCode("whatever.whatever")).toBeNull();
  });

  it("is made with one secret and refused under another", () => {
    const value = packCode("SC-2774");
    vi.stubEnv("BETTER_AUTH_SECRET", "a-different-secret-that-is-long-enough-xx");
    expect(unpackCode(value)).toBeNull();
  });

  it("is found in a Cookie header among others", () => {
    const value = encodeURIComponent(packCode("SC-8603"));
    expect(codeFromCookieHeader(`a=1; ${CODE_COOKIE}=${value}; b=2`)).toBe("SC-8603");
    expect(codeFromCookieHeader("a=1; b=2")).toBeNull();
    expect(codeFromCookieHeader(`${CODE_COOKIE}=forged`)).toBeNull();
    expect(codeFromCookieHeader(null)).toBeNull();
  });
});

describe("the rate limit", () => {
  beforeEach(() => resetRateLimits());

  it("allows 10 tries an hour from one network, then says no", () => {
    expect(LIMITS.joinCodes).toEqual({ max: 10, windowMs: 60 * 60 * 1000 });
    const start = 1_000_000;
    for (let i = 0; i < 10; i++) expect(takeToken("joinCodes", "1.2.3.4", start + i)).toBe(true);
    expect(takeToken("joinCodes", "1.2.3.4", start + 11)).toBe(false);
    // Another network is unaffected, and the hour passing gives the first its tries back.
    expect(takeToken("joinCodes", "5.6.7.8", start + 11)).toBe(true);
    expect(takeToken("joinCodes", "1.2.3.4", start + LIMITS.joinCodes.windowMs + 1)).toBe(true);
  });
});

describe("who may open /admin/codes", () => {
  const env = { ADMIN_EMAILS: " Jed.Admin@Example.com , other@example.com " };

  it("reads the list, lowercased and trimmed", () => {
    expect(adminEmails(env)).toEqual(["jed.admin@example.com", "other@example.com"]);
    expect(adminEmails({})).toEqual([]);
  });

  it("admits a verified address on the list, in any case", () => {
    expect(isCodesAdmin({ email: "JED.admin@example.com", emailVerified: true }, env)).toBe(true);
  });

  it("refuses an unverified address, an address not listed, no one signed in, and an empty list", () => {
    expect(isCodesAdmin({ email: "jed.admin@example.com", emailVerified: false }, env)).toBe(false);
    expect(isCodesAdmin({ email: "stranger@example.com", emailVerified: true }, env)).toBe(false);
    expect(isCodesAdmin(null, env)).toBe(false);
    expect(isCodesAdmin({ email: "jed.admin@example.com", emailVerified: true }, {})).toBe(false);
    expect(isCodesAdmin({ email: "", emailVerified: true }, { ADMIN_EMAILS: "," })).toBe(false);
  });
});

describe("the numbers above /admin/codes", () => {
  const row = (droppedOn: string | null, redeemedAt: string | null) => ({ code: "SC-1111", venue: null, droppedOn, redeemedAt, email: null });

  it("counts cards dropped (with a date), sign-ups, and the rate", () => {
    expect(codeStats([row("2026-12-04", "2026-12-05T00:00:00Z"), row("2026-12-04", null), row("2026-12-05", null), row(null, null)])).toEqual({
      dropped: 3,
      signUps: 1,
      rate: 33,
    });
  });
  it("has no rate until a card is dropped", () => {
    expect(codeStats([row(null, null)])).toEqual({ dropped: 0, signUps: 0, rate: null });
  });
  it("checks the two cells it saves", () => {
    expect(cleanVenue("  Ashford Glen High  ")).toBe("Ashford Glen High");
    expect(cleanVenue("   ")).toBeNull();
    expect(cleanVenue("x".repeat(201))).toBeUndefined();
    expect(cleanVenue(5)).toBeUndefined();
    expect(cleanDropDate("2026-12-04")).toBe("2026-12-04");
    expect(cleanDropDate("")).toBeNull();
    expect(cleanDropDate("2026-02-30")).toBeUndefined();
    expect(cleanDropDate("12/04/2026")).toBeUndefined();
    expect(cleanDropDate("2026-12-04; drop table users")).toBeUndefined();
  });
});

describe("the three events", () => {
  it("exist, and code_entered keeps only whether it was valid, never what was typed", () => {
    for (const name of ["join_viewed", "code_entered", "code_redeemed"]) expect(EVENT_NAMES).toContain(name);
    expect(sanitizeProps("code_entered", { valid: false, code: "SC-2774", typed: "sc 2774" })).toEqual({ valid: false });
  });
});
