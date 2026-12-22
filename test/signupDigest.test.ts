import { beforeEach, describe, expect, it, vi } from "vitest";
import { dayWindow, dueDigestDay, signupDigestEmail } from "@/lib/email/signupDigest";

// The daily "who signed up" email (Jed, Dec 14): the Pacific day, the words the morning brief reads, and
// when nothing is sent. The claim itself is test/db/signupDigest.test.ts. Every name is made up.

const repo = vi.hoisted(() => ({ claimDigest: vi.fn(), markDigestSent: vi.fn(), releaseDigest: vi.fn(), signupsBetween: vi.fn() }));
const email = vi.hoisted(() => ({ sendSignupDigest: vi.fn() }));
vi.mock("@/lib/server/repo/signups", () => repo);
vi.mock("@/lib/server/email", () => email);

const { sendDueSignupDigest } = await import("@/lib/server/signupDigest");

const ENV = { DAILY_SIGNUPS_TO: "reader@example.com", APP_URL: "https://thestatcast.com", RESEND_API_KEY: "made-up" };
/** 6:00 AM in Los Angeles on Dec 14 (standard time). */
const SIX = new Date("2026-12-14T14:00:00Z");
const hours = (w: { from: Date; to: Date }) => (w.to.getTime() - w.from.getTime()) / 3_600_000;

describe("the Pacific day", () => {
  it("runs midnight to midnight, 23 hours when the clocks go forward and 25 when they go back", () => {
    expect(dayWindow("2026-12-13")).toEqual({ from: new Date("2026-12-13T08:00:00Z"), to: new Date("2026-12-14T08:00:00Z") });
    expect(dayWindow("2027-03-14")).toEqual({ from: new Date("2027-03-14T08:00:00Z"), to: new Date("2027-03-15T07:00:00Z") });
    expect(hours(dayWindow("2027-03-14"))).toBe(23);
    expect(dayWindow("2026-11-01")).toEqual({ from: new Date("2026-11-01T07:00:00Z"), to: new Date("2026-11-02T08:00:00Z") });
    expect(hours(dayWindow("2026-11-01"))).toBe(25);
  });

  it("is due from 6 AM Pacific, for the day before, in summer and winter", () => {
    expect(dueDigestDay(new Date("2026-12-14T13:59:00Z"))).toBeNull();
    expect(dueDigestDay(SIX)).toBe("2026-12-13");
    expect(dueDigestDay(new Date("2027-07-02T12:59:00Z"))).toBeNull();
    expect(dueDigestDay(new Date("2027-07-02T13:00:00Z"))).toBe("2027-07-01");
    // Late evening Pacific is already the next day in UTC: still yesterday's digest.
    expect(dueDigestDay(new Date("2026-12-15T07:30:00Z"))).toBe("2026-12-13");
  });
});

describe("the email", () => {
  it("has one line per account in the exact format, then the admin address", () => {
    const got = signupDigestEmail(
      "2026-12-13",
      [
        { at: new Date("2026-12-13T08:05:00Z"), name: "Dana Reyes", method: "google" },
        { at: new Date("2026-12-13T21:30:00Z"), name: "  ", method: "email" },
        { at: new Date("2026-12-14T07:59:00Z"), name: null, method: "email" },
      ],
      "https://thestatcast.com/",
    );
    expect(got.subject).toBe("StatCast sign-ups for 2026-12-13: 3");
    expect(got.text).toBe(
      "12:05 AM | Dana Reyes | Google\n1:30 PM | (no name yet) | Email link\n11:59 PM | (no name yet) | Email link\nFull details: https://thestatcast.com/admin",
    );
    expect(got.html).toContain("12:05 AM | Dana Reyes | Google");
    expect(got.html).toContain('href="https://thestatcast.com/admin"');
  });

  it("says so on a day with none", () => {
    const got = signupDigestEmail("2026-12-13", [], "https://thestatcast.com");
    expect(got.subject).toBe("StatCast sign-ups for 2026-12-13: 0");
    expect(got.text).toBe("No new accounts.\nFull details: https://thestatcast.com/admin");
    expect(got.html).toContain("No new accounts.");
  });

  it("never carries an address or breaks a line, and escapes the HTML", () => {
    const got = signupDigestEmail(
      "2026-12-13",
      [
        { at: SIX, name: "someone@example.com", method: "email" },
        { at: SIX, name: "Lee | <b>\nMarcus", method: "google" },
      ],
      "https://thestatcast.com",
    );
    expect(got.text).not.toContain("@");
    expect(got.text).toContain("| Lee / <b> Marcus | Google");
    expect(got.html).toContain("Lee / &lt;b&gt; Marcus");
  });
});

describe("a tick", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    repo.claimDigest.mockResolvedValue(true);
    repo.signupsBetween.mockResolvedValue([]);
    email.sendSignupDigest.mockResolvedValue(true);
    vi.spyOn(console, "info").mockImplementation(() => {});
  });

  it("sends yesterday's, once claimed, with the day's idempotency key, and logs a count only", async () => {
    repo.signupsBetween.mockResolvedValue([{ at: SIX, name: "Dana Reyes", method: "google" }]);
    await sendDueSignupDigest(SIX, ENV);
    expect(email.sendSignupDigest).toHaveBeenCalledWith(
      "reader@example.com",
      expect.objectContaining({ subject: "StatCast sign-ups for 2026-12-13: 1" }),
      "signups/2026-12-13",
    );
    expect(repo.markDigestSent).toHaveBeenCalledWith("2026-12-13");
    expect(console.info).toHaveBeenCalledWith("[StatCast] signup digest sent: 1");
  });

  it.each([
    ["before 6 AM Pacific", new Date("2026-12-14T13:00:00Z"), ENV],
    ["without DAILY_SIGNUPS_TO", SIX, { ...ENV, DAILY_SIGNUPS_TO: "" }],
    ["without RESEND_API_KEY", SIX, { ...ENV, RESEND_API_KEY: undefined }],
  ])("does nothing %s", async (_, now, env) => {
    await sendDueSignupDigest(now, env);
    expect(repo.claimDigest).not.toHaveBeenCalled();
    expect(email.sendSignupDigest).not.toHaveBeenCalled();
  });
});
