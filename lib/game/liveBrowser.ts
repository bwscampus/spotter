import { isPhoneOrTablet, readBrowserFacts } from "./browserSupport";

// =============================================================================
// Which browsers the live board and the mic check run in (docs/SPEC.md
// section 2): Chrome and Edge on a laptop. Safari stays out until Deepgram
// audio capture is confirmed to work there; Firefox is out. Every other page
// of the site works in any browser. Anyone turned away lands on /use-chrome.
// =============================================================================

export type BrowserFamily = "chrome" | "edge" | "safari" | "firefox" | "other";

/** Which browser a user agent string is. Edge, Brave and Opera all say "Chrome" too, so the order matters. */
export function browserFamily(userAgent: string): BrowserFamily {
  if (/Firefox|FxiOS/i.test(userAgent)) return "firefox";
  if (/Edg(e|A|iOS)?\//.test(userAgent)) return "edge";
  if (/Chrome|Chromium|CriOS/.test(userAgent)) return "chrome";
  if (/Safari/.test(userAgent)) return "safari";
  return "other";
}

/** True for the browsers the live board is known to work in. Anything built on Chrome counts. */
export function runsLiveBoard(family: BrowserFamily): boolean {
  return family === "chrome" || family === "edge";
}

export const USE_CHROME_PATH = "/use-chrome";

/** Where this browser should go instead of a page that needs the mic, or null when it can stay. Browser only. */
export function liveBoardDetour(): string | null {
  const facts = readBrowserFacts();
  if (isPhoneOrTablet(facts)) return USE_CHROME_PATH;
  return runsLiveBoard(browserFamily(facts.userAgent)) ? null : USE_CHROME_PATH;
}
