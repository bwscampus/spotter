import { readFileSync } from "node:fs";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// =============================================================================
// The sign-in screens' rules (build phase 4) that need no browser: the words
// and numbers the screens show must be the ones the server enforces, sign-up
// source keeps only codes, and the card is built from real elements. The
// routes are in test/emailAuth.test.ts, the SQL in test/db/authRules.test.ts
// and the screens themselves in e2e/auth.spec.ts.
// =============================================================================

vi.mock("next/navigation", () => ({ usePathname: () => "/sign-in", useRouter: () => ({ replace: () => undefined, push: () => undefined, refresh: () => undefined }) }));

const { AuthAlert, AuthAside, AuthCard } = await import("@/components/auth/AuthCard");
const { EmailField, PasswordField, PausedButton } = await import("@/components/auth/fields");
const { clock, emailProblem, LINK_LASTS, NEW_PASSWORD_MIN, PASSWORD_HINT, PASSWORD_TOO_SHORT, RESEND_WAIT_SECONDS } = await import("@/lib/auth/checkEmail");
const { loginHref } = await import("@/lib/auth/next");
const { EXPIRED_LINK_PATH, withNext } = await import("@/lib/auth/paths");
const { cleanUtm, readSignupOrigin, readSignupSource, signupOriginBody, SIGNUP_SOURCES } = await import("@/lib/auth/signupSource");
const { TOKEN_TTL_MINUTES } = await import("@/lib/server/emailTokens");
const { emailHash, LOCKOUT_MINUTES, MAX_WRONG_TRIES } = await import("@/lib/server/lockout");
const { MIN_PASSWORD_LENGTH, passwordProblem } = await import("@/lib/server/password");
const { PRIVACY_SECTIONS } = await import("@/components/site/legal/privacyText");

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");

describe("the screens say what the server does", () => {
  it("asks a new password for the same 10 characters, in the same words", () => {
    expect(NEW_PASSWORD_MIN).toBe(MIN_PASSWORD_LENGTH);
    expect(NEW_PASSWORD_MIN).toBe(10);
    expect(passwordProblem("ninechars")?.error).toBe(PASSWORD_TOO_SHORT);
    expect(PASSWORD_HINT).toBe("At least 10 characters. A short sentence works.");
  });

  it("says how long each emailed link really lasts: 24 hours to confirm, 30 minutes to reset", () => {
    expect(TOKEN_TTL_MINUTES).toEqual({ verify: 24 * 60, reset: 30 });
    expect(LINK_LASTS).toEqual({ confirm: "24 hours", reset: "30 minutes" });
  });

  it("pauses after five wrong tries for 15 minutes (Jed, Nov 30), and the form's words say 15", () => {
    expect(MAX_WRONG_TRIES).toBe(5);
    expect(LOCKOUT_MINUTES).toBe(15);
    expect(readFileSync("components/auth/SignInForm.tsx", "utf8")).toContain("sign-in is paused for 15 minutes");
  });

  it("waits a minute between emails", () => {
    expect(RESEND_WAIT_SECONDS).toBe(60);
    expect(clock(59)).toBe("0:59");
    expect(clock(900)).toBe("15:00");
    expect(clock(0.2)).toBe("0:01");
    expect(clock(-5)).toBe("0:00");
  });

  it("never tells anyone an address already has an account: the sign-up form has no such message", () => {
    const source = readFileSync("components/auth/SignUpForm.tsx", "utf8").replace(/\/\/.*$/gm, "");
    expect(source).not.toMatch(/already have an account/i);
    expect(readFileSync("app/api/auth/signup/route.ts", "utf8")).toContain("return json(CHECK_EMAIL)");
  });

  it("keeps the wrong-try count by a hash, never by the address", () => {
    const hash = emailHash(" Coach@Example.com ");
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).toBe(emailHash("coach@example.com"));
    expect(hash).not.toContain("coach");
  });

  it("says so in the privacy policy: sign-up source and the wrong-try count", () => {
    const privacy = text(renderToStaticMarkup(h("div", null, ...PRIVACY_SECTIONS.flatMap((section) => [...section.body, ...(section.list ?? [])]).map((part, key) => h("p", { key }, part)))));
    expect(privacy).toContain("Which page of this website you signed up from");
    expect(privacy).toContain("Five in a row pause password sign-in for that address for 15 minutes");
    expect(privacy).toContain("never the address itself");
  });
});

describe("an email that can't be right", () => {
  it("is caught with what to check", () => {
    expect(emailProblem("")).toBe("Enter your email.");
    expect(emailProblem("coach.jed@example")).toBe("That email is missing something. Check the part after the @.");
    expect(emailProblem("no at sign")).not.toBeNull();
    expect(emailProblem(" coach.jed@example.com ")).toBeNull();
  });
});

describe("where an account came from", () => {
  it("is a word from the list, or direct", () => {
    for (const source of SIGNUP_SOURCES) expect(readSignupSource(source)).toBe(source);
    for (const other of ["", "DEMO", "coach@example.com", 7, null, undefined, { demo: true }]) expect(readSignupSource(other)).toBe("direct");
  });

  it("keeps a campaign word only when it is a plain code", () => {
    expect(cleanUtm("Newsletter_1")).toBe("newsletter_1");
    expect(cleanUtm("fall-2026.promo")).toBe("fall-2026.promo");
    for (const bad of ["", "two words", "dana@example.com", "<script>", "x".repeat(41), 5, null]) expect(cleanUtm(bad)).toBeNull();
  });

  it("reads a page's address or a request body, and sends only what it kept", () => {
    const origin = readSignupOrigin({ from: "demo", utm_source: "Newsletter_1", utm_medium: "Dana Ortiz", utm_campaign: ["a", "b"] });
    expect(origin).toEqual({ source: "demo", utmSource: "newsletter_1", utmMedium: null, utmCampaign: null });
    expect(signupOriginBody(origin)).toEqual({ from: "demo", utm_source: "newsletter_1" });
    expect(readSignupOrigin(undefined).source).toBe("direct");
  });
});

describe("where the screens send you", () => {
  it("carries a booth invite through sign-in and sign-up, and nothing else", () => {
    expect(loginHref("/join")).toBe("/sign-in?next=%2Fjoin");
    expect(loginHref("/join", "signup")).toBe("/sign-up?next=%2Fjoin");
    expect(withNext("/check-email", null)).toBe("/check-email");
    expect(EXPIRED_LINK_PATH).toBe("/forgot-password?expired=1");
  });
});

describe("the card and its fields are real elements", () => {
  const card = renderToStaticMarkup(
    h(AuthCard, { band: "SIGN IN", title: "Welcome back.", sub: "Your teams are where you left them.", foot: { text: "New here?", href: "/sign-up", label: "Create an account" }, legal: true, children: "the form" }),
  );

  it("has one h1, a link to the other screen, and the legal line", () => {
    expect(card.match(/<h1/g)).toHaveLength(1);
    expect(card).toContain('href="/sign-up"');
    expect(card).toContain('href="/terms"');
    expect(card).toContain('href="/privacy"');
  });

  it("an alert is announced, and its link is a real link", () => {
    const html = renderToStaticMarkup(h(AuthAlert, { head: "Too many tries.", link: { href: "/forgot-password", label: "Reset password" }, children: "Sign-in is paused." }));
    expect(html).toMatch(/^<div role="alert"/);
    expect(html).toContain('<a class="');
    expect(html).toContain('href="/forgot-password"');
  });

  it("a field's label points at its input, and an error is tied to it and marks it invalid", () => {
    const email = renderToStaticMarkup(h(EmailField, { error: "That email is missing something." }));
    expect(email).toContain('<label for="auth-email"');
    expect(email).toMatch(/<input[^>]*id="auth-email"[^>]*aria-invalid="true"[^>]*aria-describedby="auth-email-error"/);
    const password = renderToStaticMarkup(h(PasswordField, { name: "password", hint: PASSWORD_HINT }));
    expect(password).toContain('<label for="auth-password"');
    expect(password).toMatch(/<input[^>]*type="password"[^>]*aria-describedby="auth-password-note"/);
    expect(password).toMatch(/<button type="button" aria-pressed="false" aria-label="Show the password"/);
    expect(password).not.toContain("aria-invalid");
    // The wrong-password state: red border, and the alert above carries the words.
    expect(renderToStaticMarkup(h(PasswordField, { name: "password", invalid: true }))).toContain('aria-invalid="true"');
  });

  it("the paused button shows the clock but reads out one steady sentence", () => {
    const html = renderToStaticMarkup(h(PausedButton, { seconds: 899 }));
    expect(html).toContain('<span aria-hidden="true">Try again in 14:59</span>');
    expect(html).toContain("Sign-in is paused. Wait, or reset your password.");
    expect(html).not.toContain("<button");
  });

  it("the list beside the card makes only promises the code keeps, and has no '15 minutes'", () => {
    const keep = text(renderToStaticMarkup(h(AuthAside, { kind: "keep" })));
    expect(keep).toContain("Audio is never stored");
    expect(keep).toContain("Files are read, then deleted");
    expect(keep).toContain("Game logs are opt-in");
    expect(keep).not.toMatch(/PLACEHOLDER/);
    const get = text(renderToStaticMarkup(h(AuthAside, { kind: "get" })));
    expect(get).toContain("WHAT YOU GET");
    expect(get + keep + card).not.toMatch(/15 minutes from roster|about 15 minutes/i);
  });
});
