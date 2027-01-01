import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, Fragment, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PRIVACY_SHORT, privacySections } from "@/components/site/legal/privacyText";
import { contactEmail, messageError, readContact } from "@/lib/contact";
import { EVENTS_KEEP_DAYS, SESSION_DAYS, STALE_DRAFT_DAYS } from "@/lib/legal/keep";
import { contactAddress, inboxAddress } from "@/lib/site";
import { LIMITS, resetRateLimits, takeToken } from "@/lib/server/rateLimit";

// The Privacy page, Contact and the open routes' limiter (Dec 6). The page's
// promises must be what the code does. Every name is made up.

const ROOT = join(__dirname, "..");
const html = (node: ReactNode) => renderToStaticMarkup(createElement(Fragment, null, node));
const privacyText = () =>
  privacySections("inbox@example.com")
    .flatMap((section) => [...section.body, ...(section.list ?? [])])
    .map((node) => (typeof node === "string" ? node : html(node)))
    .join("\n");

describe("the Privacy page", () => {
  it("names the keep periods the code deletes by", () => {
    const text = privacyText();
    expect(text).toContain(`after ${EVENTS_KEEP_DAYS / 365} years`);
    expect(text).toContain(`${STALE_DRAFT_DAYS} days after its date`);
    expect(text).toContain(`signed in for ${SESSION_DAYS} days`);
    const housekeeping = readFileSync(join(ROOT, "lib/server/housekeeping.ts"), "utf8");
    expect(housekeeping).toMatch(/delete from app_events where at < now\(\) - make_interval\(days => \$\{EVENTS_KEEP_DAYS\}\)/);
    expect(housekeeping).toMatch(/delete from feedback_answers where created_at < now\(\) - make_interval\(days => \$\{EVENTS_KEEP_DAYS\}\)/);
    expect(readFileSync(join(ROOT, "db/migrations/0025_draft_games.sql"), "utf8")).toContain(`game_date < current_date - ${STALE_DRAFT_DAYS}`);
    expect(readFileSync(join(ROOT, "lib/server/betterAuth.ts"), "utf8")).toMatch(/expiresIn: SESSION_DAYS \* DAY_S/);
  });

  it("promises what the code does about voice and uploads", () => {
    expect(readFileSync(join(ROOT, "lib/deepgram/config.ts"), "utf8")).toMatch(/MIP_OPT_OUT = "true"/);
    expect(readFileSync(join(ROOT, "lib/ai/openrouter.ts"), "utf8")).toMatch(/zdr: true, data_collection: "deny"/);
    expect(privacyText()).toContain("never train on it".replace("never ", "don't "));
  });

  it("says what goes between booth laptops, and what stays in the browser (Jed, Jan 1)", () => {
    const text = privacyText();
    expect(text).toContain("they're told which one by a short code, never the words");
    expect(text).toContain("what's gray on your last few boards (as short codes)");
    // The relay's message holds ids and nothing anybody could read.
    expect(readFileSync(join(ROOT, "lib/booth/wire.ts"), "utf8")).toContain("readItemIds");
  });

  it("says accounts are for 13 and older, with an OK under 18, and how to delete everything", () => {
    const text = privacyText();
    expect(text).toContain("13 and older");
    expect(text).toContain("parent's, guardian's or school's OK");
    expect(PRIVACY_SHORT.map(([label]) => label)).toContain("Leaving");
    expect(text).toContain("Delete my account");
  });

  it("gives the inbox it's handed, and the Contact page without one", () => {
    expect(privacyText()).toContain("mailto:inbox@example.com");
    const without = privacySections(null)
      .flatMap((s) => s.body)
      .map((node) => (typeof node === "string" ? node : html(node)))
      .join("");
    expect(without).not.toContain("mailto:");
    expect(without).toContain('href="/contact"');
  });
});

describe("contactAddress", () => {
  it("is EMAIL_REPLY_TO when it's an address, and nothing otherwise", () => {
    expect(contactAddress({ EMAIL_REPLY_TO: " hello@thestatcast.com " })).toBe("hello@thestatcast.com");
    expect(contactAddress({ EMAIL_REPLY_TO: "StatCast <hello@thestatcast.com>" })).toBeNull();
    expect(contactAddress({})).toBeNull();
  });

  it("never shows a personal inbox on the pages, though Contact still sends to it", () => {
    for (const address of ["someone@gmail.com", "someone@yahoo.com", "someone@outlook.com", "someone@icloud.com", "someone@proton.me"]) {
      expect(contactAddress({ EMAIL_REPLY_TO: address })).toBeNull();
      expect(inboxAddress({ EMAIL_REPLY_TO: address })).toBe(address);
    }
    expect(contactAddress({ EMAIL_REPLY_TO: "inbox@example.com" })).toBe("inbox@example.com");
  });
});

describe("readContact and contactEmail", () => {
  it("needs an email and a message, and cleans the rest", () => {
    expect(readContact({ email: "nope", message: "" })).toEqual({ ok: false, fields: ["email", "message"] });
    const read = readContact({ topic: "privacy", name: " Dana Reyes ", email: "DANA@Example.com", message: " Please remove #4. " });
    expect(read).toEqual({ ok: true, message: { topic: "privacy", name: "Dana Reyes", email: "dana@example.com", message: "Please remove #4." } });
  });

  it("never cuts a long message: it says how much is too much", () => {
    const long = "x".repeat(4050);
    expect(readContact({ email: "dana@example.com", message: long })).toEqual({ ok: false, fields: ["message"] });
    expect(messageError(long)).toBe("That's 50 characters too long to send here. Shorten it, or email it to us.");
    expect(messageError("")).toBe("Write a message first.");
    expect(messageError("x".repeat(4000))).toBeUndefined();
  });

  it("escapes what was typed, keeps headers to one line, and replies to the sender", () => {
    const email = contactEmail({ topic: "bug", name: "Dana\r\nBcc: x@example.com", email: "dana@example.com", message: "<script>alert(1)</script>" });
    expect(email.replyTo).toBe("dana@example.com");
    expect(email.html).not.toContain("<script>");
    expect(email.text).not.toMatch(/\nBcc:/);
  });
});

describe("takeToken", () => {
  it("lets 5 Contact messages an hour through per network, then none until the hour is up", () => {
    resetRateLimits();
    const now = Date.now();
    for (let i = 0; i < LIMITS.contact.max; i++) expect(takeToken("contact", "1.2.3.4", now)).toBe(true);
    expect(takeToken("contact", "1.2.3.4", now)).toBe(false);
    expect(takeToken("contact", "5.6.7.8", now)).toBe(true);
    expect(takeToken("contact", "1.2.3.4", now + LIMITS.contact.windowMs)).toBe(true);
  });
});
