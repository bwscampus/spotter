import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { initialsFor } from "@/lib/auth/initials";
import { SIGN_IN_LINK_MINUTES, signInEmail } from "@/lib/email/signInEmail";
import { contentSecurityPolicy, securityHeaders } from "@/lib/securityHeaders";
import { configProblems } from "@/lib/server/config";

// Sign-in's pieces that need no database: the email, the initials, the
// startup config check and the headers. The flow itself: test/db/betterAuth.test.ts.

const URL_ = "https://thestatcast.com/api/auth/magic-link/verify?token=abc&callbackURL=%2Fteams";

describe("the sign-in email", () => {
  it("has one button, one link, and plain words", () => {
    const email = signInEmail(URL_);
    expect(email.subject).toBe("Your StatCast sign-in link");
    expect(email.html.match(/<a /g)).toHaveLength(1);
    expect(email.html).toContain(">Sign in to StatCast</a>");
    expect(email.text).toContain(URL_);
    expect(email.text).toContain(`for the next ${SIGN_IN_LINK_MINUTES} minutes`);
    expect(SIGN_IN_LINK_MINUTES).toBe(15);
  });

  it("escapes the link in the HTML", () => {
    expect(signInEmail(`${URL_}&x="><script>`).html).not.toContain("<script>");
  });
});

describe("initials for the profile button", () => {
  it.each([
    ["Dana Reyes", "dana@example.com", "DR"],
    ["Dana Maria Reyes", "dana@example.com", "DR"],
    ["dana", "x@example.com", "D"],
    ["", "pat@example.com", "P"],
    [null, "  quinn@example.com", "Q"],
  ])("%j, %j → %s", (name, email, expected) => {
    expect(initialsFor(name, email)).toBe(expected);
  });
});

describe("the startup config check on Railway", () => {
  const good = {
    RAILWAY_ENVIRONMENT_NAME: "testrun2",
    DATABASE_URL: "postgresql://app_rw_login:x@postgres.railway.internal:5432/railway",
    BETTER_AUTH_SECRET: "x".repeat(44),
    GOOGLE_CLIENT_ID: "id.apps.googleusercontent.com",
    GOOGLE_CLIENT_SECRET: "secret",
    RESEND_API_KEY: "re_x",
    EMAIL_FROM: "StatCast <team@updates.thestatcast.com>",
    APP_URL: "https://spotter-testrun2.up.railway.app",
    OPENROUTER_API_KEY: "sk-or-test",
    CRON_SECRET: "c".repeat(48),
  };

  it("passes with every sign-in variable set", () => {
    expect(configProblems(good)).toEqual([]);
  });

  it("refuses to start without the secret, Google's secret, or with a short secret", () => {
    expect(configProblems({ ...good, BETTER_AUTH_SECRET: "" })).toContain("BETTER_AUTH_SECRET is not set");
    expect(configProblems({ ...good, GOOGLE_CLIENT_SECRET: "" })).toContain("GOOGLE_CLIENT_SECRET is not set");
    expect(configProblems({ ...good, OPENROUTER_API_KEY: "" })).toContain("OPENROUTER_API_KEY is not set");
    expect(configProblems({ ...good, BETTER_AUTH_SECRET: "short" })).toContain("BETTER_AUTH_SECRET must be at least 32 characters");
  });

  it("refuses to start without a long CRON_SECRET for the email job", () => {
    expect(configProblems({ ...good, CRON_SECRET: "" })).toContain("CRON_SECRET is not set");
    expect(configProblems({ ...good, CRON_SECRET: "short" })).toContain("CRON_SECRET must be at least 32 characters");
  });

  it("doesn't need a STATS_TOKEN, but refuses a short one", () => {
    expect(configProblems({ ...good, STATS_TOKEN: "" })).toEqual([]);
    expect(configProblems({ ...good, STATS_TOKEN: "s".repeat(32) })).toEqual([]);
    expect(configProblems({ ...good, STATS_TOKEN: "short" })).toEqual(["STATS_TOKEN must be at least 32 characters"]);
  });

  it("refuses a From address off updates.thestatcast.com", () => {
    expect(configProblems({ ...good, EMAIL_FROM: "StatCast <team@thestatcast.com>" })).toContain("EMAIL_FROM must be an address on updates.thestatcast.com");
    expect(configProblems({ ...good, EMAIL_FROM: "team@updates.thestatcast.com" })).toEqual([]);
  });

  it("no longer needs the old Google button's browser client id", () => {
    expect(configProblems({ ...good, NEXT_PUBLIC_GOOGLE_CLIENT_ID: undefined })).toEqual([]);
  });
});

describe("headers", () => {
  it("let no Google script, frame or popup in: Google sign-in is a redirect", () => {
    const csp = contentSecurityPolicy(true);
    expect(csp).not.toContain("accounts.google.com");
    expect(csp).toContain("frame-src 'none'");
    expect(securityHeaders(true)).toContainEqual({ key: "Cross-Origin-Opener-Policy", value: "same-origin" });
  });
});

describe("sending the sign-in email", () => {
  const send = vi.fn();
  beforeEach(() => {
    vi.resetModules();
    send.mockReset();
    vi.doMock("resend", () => ({
      Resend: class {
        emails = { send };
      },
    }));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("sends through Resend from EMAIL_FROM", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("EMAIL_FROM", "StatCast <team@updates.thestatcast.com>");
    send.mockResolvedValue({ data: { id: "1" }, error: null });
    const { sendSignInLink } = await import("@/lib/server/email");
    await sendSignInLink("dana@example.com", URL_);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ from: "StatCast <team@updates.thestatcast.com>", to: "dana@example.com", subject: "Your StatCast sign-in link" }),
    );
  });

  it("throws when Resend refuses, and logs no address or link", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    send.mockResolvedValue({ data: null, error: { name: "validation_error", message: "dana@example.com is invalid" } });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { sendSignInLink } = await import("@/lib/server/email");
    await expect(sendSignInLink("dana@example.com", URL_)).rejects.toThrow();
    const logged = log.mock.calls.flat().join(" ");
    expect(logged).toContain("validation_error");
    expect(logged).not.toContain("dana@example.com");
    expect(logged).not.toContain("token=");
  });

  it("in production without a key, refuses to pretend it sent", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("EMAIL_OUTBOX", "/tmp/should-not-be-written");
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const { sendSignInLink } = await import("@/lib/server/email");
    await expect(sendSignInLink("dana@example.com", URL_)).rejects.toThrow();
    expect(info).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });
});
