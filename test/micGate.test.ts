// @vitest-environment jsdom
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BottomBar } from "@/components/ds/Chrome";
import { gateFor, helpBrowserOf, helpOrder, isDeniedError, MIC_ASK_LINE } from "@/components/live/MicGate";
import { SOCIAL_LINKS } from "@/lib/brand";

// Our screen before the browser's mic prompt, and the blocked-mic help (SPEC,
// Live Screen); and the bottom bar's social links, hidden until Jed sends them.

const CHROME = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const EDGE = `${CHROME} Edg/131.0.0.0`;
const SAFARI = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";

describe("the mic screen", () => {
  it("says the spec's words", () => {
    expect(MIC_ASK_LINE).toBe("StatCast listens for player names so it can open the right tile. Audio is processed live and never stored.");
  });

  it("opens our screen when the browser hasn't asked yet, the help when it's blocked, nothing once allowed", () => {
    expect(gateFor("prompt", false)).toBe("ask");
    expect(gateFor("prompt", true)).toBe("ask");
    expect(gateFor("unknown", false)).toBe("ask");
    expect(gateFor("unknown", true)).toBeNull();
    expect(gateFor("denied", false)).toBe("blocked");
    expect(gateFor("granted", false)).toBeNull();
  });

  it("knows the browser's no from the mic's error", () => {
    expect(isDeniedError("Microphone permission denied. Allow the mic for this site.")).toBe(true);
    expect(isDeniedError("No microphone found.")).toBe(false);
    expect(isDeniedError(null)).toBe(false);
  });

  it("shows the reader's own browser first", () => {
    expect(helpBrowserOf(CHROME)).toBe("chrome");
    expect(helpBrowserOf(EDGE)).toBe("edge");
    expect(helpBrowserOf(SAFARI)).toBe("safari");
    expect(helpBrowserOf("")).toBe("chrome");
    expect(helpOrder("safari")).toEqual(["safari", "chrome", "edge"]);
    expect(helpOrder("chrome")).toEqual(["chrome", "edge", "safari"]);
  });
});

describe("the bottom bar's social links (Jed, Dec 6: hidden until he sends them)", () => {
  it("has none, and draws none", () => {
    expect(SOCIAL_LINKS).toEqual([]);
    const html = renderToStaticMarkup(createElement(BottomBar));
    const slot = html.match(/<div data-slot="social"[^>]*>(.*?)<\/div>/);
    expect(slot?.[0]).toContain('aria-hidden="true"');
    expect(slot?.[1]).toBe("");
    expect(html).not.toMatch(/instagram|twitter|facebook|tiktok|youtube|x\.com/i);
  });
});
