// @vitest-environment jsdom
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BottomBar } from "@/components/ds/Chrome";
import { gateFor, helpBrowserOf, helpOrder, isDeniedError, isMissingError, MIC_ASK_LINE, micErrorLine } from "@/components/live/MicGate";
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

describe("why the mic didn't turn on", () => {
  // The hook's own words (lib/audio/useMicrophone.ts, which is pinned).
  const HELD = "The input device could not be opened. Another app may be holding it.";
  const OTHER = "The microphone could not be opened. Turn it on again, or pick another device under Audio.";
  const NONE = "No microphone found. Plug in your headset and turn the mic on again.";
  it("says what to do next, with the menu's own button where there is one", () => {
    expect(micErrorLine(HELD, true)).toBe(
      "The mic wouldn't open. Another app may be using it: close that app and turn the mic on again, or pick another mic in the … menu.",
    );
    expect(micErrorLine(OTHER, true)).toBe("The mic wouldn't open. Turn it on again, or pick another mic in the … menu.");
    // The practice step has no menu.
    expect(micErrorLine(HELD, false)).toBe("The mic wouldn't open. Another app may be using it: close that app and turn the mic on again.");
    expect(micErrorLine(OTHER, false)).toBe("The mic wouldn't open. Turn it on again.");
    expect(micErrorLine(NONE, true)).toBe(NONE);
    expect(micErrorLine(null, true)).toBeNull();
  });
  it("knows when the mic picked last time is only unplugged", () => {
    expect(isMissingError("The selected input device is not available. Plug it in or pick another device.")).toBe(true);
    expect(isMissingError(NONE)).toBe(false);
    expect(isMissingError(null)).toBe(false);
  });
});

describe("the bottom bar's social links (Jed, Dec 11: Instagram)", () => {
  it("has Instagram, which opens in a new tab", () => {
    expect(SOCIAL_LINKS).toEqual([{ label: "Instagram", href: "https://www.instagram.com/stat_cast/" }]);
    const html = renderToStaticMarkup(createElement(BottomBar));
    const slot = html.match(/<div data-slot="social"[^>]*>(.*?)<\/div>/);
    expect(slot?.[0].match(/^<div[^>]*>/)?.[0]).not.toContain("aria-hidden");
    expect(slot?.[1]).toContain('aria-label="Instagram"');
    expect(slot?.[1]).toContain('href="https://www.instagram.com/stat_cast/"');
    expect(slot?.[1]).toContain('rel="noopener noreferrer"');
    expect(html).not.toMatch(/twitter|facebook|tiktok|youtube|x\.com/i);
  });
});
