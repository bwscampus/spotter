import { describe, expect, it } from "vitest";
import { oneClickUrl, readUnsubscribeToken, unsubscribeToken, unsubscribeUrl } from "@/lib/server/unsubscribe";

const SECRET = "a-made-up-secret-for-tests-only-0123456789";
const OWNER = "4b1f2c3d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";

describe("unsubscribe tokens", () => {
  it("names the account and the kind of email", () => {
    for (const kind of ["reminders", "recaps", "tips"] as const) {
      expect(readUnsubscribeToken(unsubscribeToken(OWNER, kind, SECRET), SECRET)).toEqual({ ownerId: OWNER, kind });
    }
  });

  it("refuses a token changed to another account or another kind", () => {
    const token = unsubscribeToken(OWNER, "recaps", SECRET);
    const [, code, signature] = token.split(".");
    expect(readUnsubscribeToken(`9b1f2c3d-5e6f-4a7b-8c9d-0e1f2a3b4c5d.${code}.${signature}`, SECRET)).toBeNull();
    expect(readUnsubscribeToken(`${OWNER}.t.${signature}`, SECRET)).toBeNull();
  });

  it("refuses a token signed with another secret", () => {
    expect(readUnsubscribeToken(unsubscribeToken(OWNER, "tips", "another-made-up-secret-0123456789abcdef"), SECRET)).toBeNull();
  });

  it("refuses anything malformed", () => {
    for (const bad of [undefined, null, 42, "", "a.b.c", `${OWNER}.r`, `${OWNER}.x.${"a".repeat(32)}`, `not-a-uuid.r.${"a".repeat(32)}`, "x".repeat(500)]) {
      expect(readUnsubscribeToken(bad, SECRET)).toBeNull();
    }
  });

  it("doesn't make or read tokens without a secret", () => {
    expect(() => unsubscribeToken(OWNER, "tips", "")).toThrow();
    expect(readUnsubscribeToken(unsubscribeToken(OWNER, "tips", SECRET), "")).toBeNull();
  });

  it("links to the page, and to the one-click endpoint mail apps post to", () => {
    const token = unsubscribeToken(OWNER, "reminders", SECRET);
    expect(unsubscribeUrl("https://test.thestatcast.com", token)).toBe(`https://test.thestatcast.com/unsubscribe?t=${token}`);
    expect(oneClickUrl("https://test.thestatcast.com/", token)).toBe(`https://test.thestatcast.com/api/unsubscribe?t=${token}`);
  });
});
