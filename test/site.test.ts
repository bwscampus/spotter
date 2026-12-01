import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// =============================================================================
// The public website (build phase 3): what its pages promise, the demo's
// speech adapter, and the contact form. Rendered to markup or called as
// plain functions; the browser tests are in e2e/site.spec.ts.
// =============================================================================

vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ replace: () => undefined, push: () => undefined }) }));

type Sent = { sent: true } | { sent: false; code: string };
const sendEmail = vi.fn<(message: unknown) => Promise<Sent>>(async () => ({ sent: true }));
vi.mock("@/lib/server/email", () => ({ sendEmail: (message: unknown) => sendEmail(message) }));

const { Hero } = await import("@/components/site/home/Hero");
const { TaleOfTheTape } = await import("@/components/site/home/TaleOfTheTape");
const { Faq, FounderNote, WhatYouNeed } = await import("@/components/site/home/NeedNoteFaq");
const { Storylines } = await import("@/components/site/home/NamesAndStories");
const { HowItWorksSteps } = await import("@/components/site/HowItWorks");
const { LegalPage } = await import("@/components/site/legal/LegalPage");
const { PRIVACY_SECTIONS, PRIVACY_SHORT } = await import("@/components/site/legal/privacyText");
const { TERMS_SECTIONS } = await import("@/components/site/legal/termsText");
const { plainWords, speechResults } = await import("@/lib/demo/webSpeech");
const { contactEmail, escapeHtml, readContact } = await import("@/lib/site/contact");
const { signUpHref, DEMO_PAGE_NAMES, HOME_DEMO_NAMES, HOME_DEMO_SLIDES } = await import("@/lib/site/links");
const { buildPracticeGame } = await import("@/lib/practice/practiceGame");
const { DEMO_STORIES } = await import("@/lib/practice/stories");
const { SpotterEngine } = await import("@/lib/matching/SpotterEngine");
const { isPublicPath } = await import("@/lib/publicPaths");
const { resetRateLimits, RATE_LIMITS } = await import("@/lib/server/rateLimit");
const { POST: contactRoute } = await import("@/app/api/contact/route");
const { CONTACT_EMAIL, PUBLIC_PAGES } = await import("@/lib/ui/site");

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ");

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sources(path) : [path];
  });
}

describe("what the home page says", () => {
  const home = text([Hero, TaleOfTheTape, WhatYouNeed, FounderNote, Faq, Storylines].map((part) => renderToStaticMarkup(h(part))).join(" "));

  it("says Chrome or Edge, and never Safari: Safari isn't confirmed to work", () => {
    expect(home).toContain("A laptop with Chrome or Edge");
    expect(home).toContain("CHROME OR EDGE ON A LAPTOP");
    expect(home).not.toMatch(/safari/i);
  });

  it("answers What do I need? once", () => {
    expect(home.match(/What do I need\?/g)).toHaveLength(1);
  });

  it("promises what the code does: audio never stored, free while we launch", () => {
    expect(home).toContain("No. Audio is never stored. It's only streamed for speech recognition while the board is listening.");
    expect(home).toContain("Free while we launch.");
  });

  it("says nothing about installing an app, and nothing about how many minutes setup takes", () => {
    expect(home).not.toMatch(/get the app|download the app|about 15 minutes/i);
    expect(home).toContain("NOTHING TO INSTALL");
  });

  it("leaves the founder's own facts as placeholders until he gives them", () => {
    expect(home).toContain("[PLACEHOLDER: name]");
    expect(home).toContain("[PLACEHOLDER: the founder's note");
    expect(home).not.toMatch(/2½ hours|two and a half hours|Southern California/);
  });

  it("names a storyline's source by team and day, never by a file: file names are not kept", () => {
    const pages = home + text(renderToStaticMarkup(h(HowItWorksSteps)));
    expect(pages).toContain("Valley Ridge stats, Nov 29");
    expect(pages).not.toMatch(/names the file it came from/);
    for (const story of DEMO_STORIES) expect(story.source).not.toMatch(/\.(pdf|csv|xlsx|jpg)/i);
  });

  it("sends Try it free to sign-up with where it was clicked", () => {
    expect(renderToStaticMarkup(h(Hero))).toContain('href="/sign-up?from=landing"');
    expect(signUpHref("demo")).toBe("/sign-up?from=demo");
  });
});

describe("How it works", () => {
  const page = text(renderToStaticMarkup(h(HowItWorksSteps)));

  it("has the five steps, in order", () => {
    const at = ["Upload what the schools send you", "Review rosters and add pronunciations", "Get your board and storylines", "Call the game", "Get the post-game recap"].map(
      (title) => page.indexOf(title),
    );
    expect(at.every((index) => index >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it("makes the file promise word for word", () => {
    expect(page).toContain("Files are read, then deleted. We never store them.");
  });
});

describe("the legal pages", () => {
  const privacy = text(
    renderToStaticMarkup(
      h(LegalPage, { kicker: "PRIVACY POLICY", title: "Privacy policy", lede: "", short: PRIVACY_SHORT, sections: PRIVACY_SECTIONS, other: { href: "/terms", label: "Terms of service" }, signedIn: false }),
    ),
  );
  const terms = text(
    renderToStaticMarkup(h(LegalPage, { kicker: "TERMS", title: "Terms of service", lede: "", sections: TERMS_SECTIONS, other: { href: "/privacy", label: "Privacy policy" }, signedIn: false })),
  );

  it("say the shared game log is off unless turned on, and what it really keeps", () => {
    expect(privacy).toContain("Off by default.");
    expect(privacy).toContain("off unless you turn it on");
    // The scrubbed copy keeps last names (lib/log/scrub.ts). The page must not say names are removed.
    expect(privacy).toContain("Last names stay.");
    expect(privacy).toContain("keeps players' last names");
    expect(privacy).not.toMatch(/on by default|names replaced by (ids|numbers)/i);
  });

  it("say audio is never stored and files are read then dropped", () => {
    expect(privacy).toContain("never records or stores audio");
    expect(privacy).toContain("We never store the files themselves");
    expect(privacy).toContain("We don't sell your data");
  });

  it("name the companies the code really uses", () => {
    for (const company of ["Railway", "Deepgram", "OpenRouter", "Anthropic", "Resend", "Google"]) expect(privacy).toContain(company);
  });

  it("say accounts are for 13 and older, in both", () => {
    expect(privacy).toContain("13 and older");
    expect(terms).toContain("13 or older");
    expect(privacy + terms).not.toMatch(/accounts are for adults/i);
  });

  it("keep every fact nobody has given as a placeholder, and say a lawyer hasn't read them", () => {
    for (const page of [privacy, terms]) {
      expect(page).toContain("[PLACEHOLDER: legal name]");
      expect(page).toContain("Effective [PLACEHOLDER: date]");
      expect(page).toContain("[PLACEHOLDER: LEGAL REVIEW]");
    }
    expect(terms).toContain("[PLACEHOLDER: governing law and venue.]");
  });

  it("give every section a place to jump to", () => {
    const html = renderToStaticMarkup(
      h(LegalPage, { kicker: "", title: "", lede: "", sections: TERMS_SECTIONS, other: { href: "/privacy", label: "Privacy policy" }, signedIn: false }),
    );
    TERMS_SECTIONS.forEach((_, index) => {
      expect(html).toContain(`id="s${index + 1}"`);
      expect(html).toContain(`href="#s${index + 1}"`);
    });
  });
});

describe("the demo's speech adapter", () => {
  it("turns what the browser heard into plain lowercase words", () => {
    expect(plainWords("Play action, Whitford… to O'Brien-Smith!")).toEqual(["play", "action", "whitford", "to", "o'brien-smith"]);
    expect(plainWords("  ")).toEqual([]);
  });

  it("keeps a phrase's word times the same from interim to final, and apart from the next phrase", () => {
    const interim = speechResults("play action", false, 2);
    const final = speechResults("play action Whitford", true, 2);
    expect(final.channel.alternatives[0].words[0].start).toBe(interim.channel.alternatives[0].words[0].start);
    expect(final.is_final).toBe(true);
    expect(interim.is_final).toBe(false);
    expect(speechResults("Banks", true, 3).start).toBeGreaterThan(final.start + final.duration);
  });

  it("opens the right player through the real matcher", () => {
    const game = buildPracticeGame();
    const engine = new SpotterEngine(game.watchlist, { sport: "football", teamCues: game.teamCues });
    const outcome = engine.process(speechResults("Play action, Whitford", true, 0), 1);
    expect(outcome.display?.players.map((player) => player.last_name)).toEqual(["Whitford"]);
  });

  it("offers only names that are on the demo's board", () => {
    const keys = new Set((buildPracticeGame().board ?? []).map((player) => player.key));
    for (const name of [...HOME_DEMO_NAMES, ...DEMO_PAGE_NAMES]) expect(keys.has(name.key), name.name).toBe(true);
    for (const key of HOME_DEMO_SLIDES) expect(keys.has(key), key).toBe(true);
    for (const story of DEMO_STORIES) if (story.playerKey) expect(keys.has(story.playerKey), story.id).toBe(true);
  });
});

describe("the demo keeps nothing and calls nobody", () => {
  const files = [...sources("components/site"), ...sources("lib/demo"), "lib/site/links.ts", "lib/site/samples.ts", "lib/site/templates.ts", "lib/practice/stories.ts"];

  it("no Deepgram, no token, no storage, no analytics in the website's own code", () => {
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      // The contact form is the one thing that talks to the server, and only to /api/contact.
      if (file.endsWith("ContactForm.tsx")) {
        expect(source.match(/api<[^>]*>\(\s*"POST",\s*"([^"]+)"/)?.[1]).toBe("/api/contact");
        continue;
      }
      expect(source, file).not.toMatch(/useDeepgramStream|useMicrophone|\/api\/|fetch\(|localStorage|sessionStorage|indexedDB|track\(|logWriter/);
    }
  });

  it("uses the design tokens: the only raw colours are white on a team's colour", () => {
    for (const file of sources("components/site")) {
      const hexes = readFileSync(file, "utf8").match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
      expect(hexes.filter((hex) => hex.toLowerCase() !== "#ffffff"), file).toEqual([]);
    }
  });
});

describe("the contact form's rules", () => {
  const good = { topic: "bug", name: " Dana ", email: " Coach@Example.com ", message: " The roster read 00 as 0. " };

  it("cleans a good message", () => {
    expect(readContact(good)).toEqual({ ok: true, message: { topic: "bug", name: "Dana", email: "coach@example.com", message: "The roster read 00 as 0." } });
  });

  it("says which fields to fix", () => {
    expect(readContact({ ...good, email: "" })).toEqual({ ok: false, fields: ["email"] });
    expect(readContact({ ...good, email: "not an email" })).toEqual({ ok: false, fields: ["email"] });
    expect(readContact({ ...good, message: "   " })).toEqual({ ok: false, fields: ["message"] });
    expect(readContact({ ...good, message: "x".repeat(4001) })).toEqual({ ok: false, fields: ["message"] });
    expect(readContact(null)).toEqual({ ok: false, fields: ["email", "message"] });
  });

  it("falls back to Something else for a topic it doesn't know", () => {
    const read = readContact({ ...good, topic: "<script>" });
    expect(read.ok && read.message.topic).toBe("other");
  });

  it("escapes everything a visitor typed before it goes into the email", () => {
    expect(escapeHtml(`<b onclick="x">Tom & 'Jerry'</b>`)).toBe("&lt;b onclick=&quot;x&quot;&gt;Tom &amp; &#39;Jerry&#39;&lt;/b&gt;");
    const email = contactEmail("us@example.com", { topic: "help", name: "<img src=x>", email: "a@b.co", message: "<script>alert(1)</script>\nline two" });
    expect(email.html).not.toMatch(/<script|<img/);
    expect(email.replyTo).toBe("a@b.co");
    expect(email.to).toBe("us@example.com");
    expect(email.subject).not.toMatch(/[\r\n]/);
  });

  it("keeps a line break in a name out of the From line", () => {
    const email = contactEmail("us@example.com", { topic: "help", name: "Dana\r\nBcc: everyone@example.com", email: "a@b.co", message: "hi" });
    expect(email.text.split("\n")[0]).toBe("From: Dana Bcc: everyone@example.com <a@b.co>");
  });
});

describe("POST /api/contact", () => {
  const send = (body: unknown, headers: Record<string, string> = {}) =>
    contactRoute(
      new Request("https://spotter.test/api/contact", {
        method: "POST",
        headers: { "sec-fetch-site": "same-origin", "content-type": "application/json", "x-real-ip": "203.0.113.9", ...headers },
        body: JSON.stringify(body),
      }),
    );
  const good = { topic: "help", name: "Dana", email: "coach@example.com", message: "Hello" };

  beforeEach(() => {
    resetRateLimits();
    sendEmail.mockClear();
    sendEmail.mockResolvedValue({ sent: true });
  });

  it("emails us, with the visitor as the reply address, and never a copy to the visitor", async () => {
    const response = await send(good);
    expect(response.status).toBe(200);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    const message = sendEmail.mock.calls[0][0] as { to: string; replyTo: string; kind: string };
    expect(message).toMatchObject({ to: CONTACT_EMAIL, replyTo: "coach@example.com", kind: "contact" });
  });

  it("refuses another site's page", async () => {
    expect((await send(good, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("says which fields are wrong, and sends nothing", async () => {
    const response = await send({ ...good, email: "" });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: "bad_fields", fields: ["email"] });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("answers a script that fills the hidden box as if it sent, and sends nothing", async () => {
    const response = await send({ ...good, website: "https://spam.example" });
    expect(response.status).toBe(200);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("stops one network after a handful an hour", async () => {
    for (let i = 0; i < RATE_LIMITS.contactIp.limit; i += 1) expect((await send(good)).status).toBe(200);
    expect((await send(good)).status).toBe(429);
    // Another network is not held up by the first.
    expect((await send(good, { "x-real-ip": "203.0.113.10" })).status).toBe(200);
  });

  it("refuses a body that is far too big", async () => {
    expect((await send({ ...good, message: "x".repeat(20_000) })).status).toBe(413);
  });

  it("says so when the email could not be sent", async () => {
    sendEmail.mockResolvedValue({ sent: false, code: "send_failed" });
    const response = await send(good);
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ code: "not_sent" });
  });

  it("writes nothing a visitor typed to the log", async () => {
    const logged: string[] = [];
    const spies = (["log", "info", "warn", "error"] as const).map((level) => vi.spyOn(console, level).mockImplementation((...args) => void logged.push(args.join(" "))));
    sendEmail.mockResolvedValue({ sent: false, code: "send_failed" });
    await send({ ...good, message: "a secret roster note" });
    for (const spy of spies) spy.mockRestore();
    expect(logged.join("\n")).not.toMatch(/secret roster note|coach@example\.com|Dana/);
  });
});

describe("who may open what", () => {
  it("anyone may open the website's pages, and nothing private", () => {
    for (const path of PUBLIC_PAGES) expect(isPublicPath(path), path).toBe(true);
    for (const path of ["/home", "/teams", "/games", "/settings", "/setup/try", "/demo-private"]) expect(isPublicPath(path), path).toBe(false);
  });

  it("forwards the old /login to the new sign-in screens, the particular cases first", () => {
    const config = readFileSync("next.config.ts", "utf8");
    const signUp = config.indexOf('key: "mode", value: "signup" }], destination: "/sign-up"');
    const expired = config.indexOf('key: "error", value: "recovery" }], destination: "/forgot-password?expired=1"');
    const plain = config.indexOf('{ source: "/login", destination: "/sign-in"');
    expect(signUp).toBeGreaterThan(-1);
    expect(expired).toBeGreaterThan(signUp);
    expect(plain).toBeGreaterThan(expired);
  });
});
