// =============================================================================
// Which device and browser a visitor is on, and what that means for them
// (SPEC, Sign-In Screen; Jed, Dec 2):
// - Chrome, Edge and other browsers on Chrome's engine (Brave, Arc, Opera,
//   Vivaldi) on a laptop: in.
// - Safari on a laptop: in, but the account needs a mic check before its first game.
// - Firefox and anything else on a laptop: "Use Chrome or Edge".
// - Phones and tablets, any browser: never blocked. They sign up and are sent on to the laptop.
//
// Read from the User-Agent, the standard way: Firefox sends no client hints.
// An iPad says it's a Mac; the browser tells it apart by its touch screen and
// sets TOUCH_COOKIE, which the server reads with the User-Agent.
// =============================================================================

export type Device = "laptop" | "phone";
export type Browser = "chrome" | "edge" | "chromium" | "safari" | "firefox" | "other";
export type Verdict = "ok" | "safari" | "blocked";
export type Visitor = { device: Device; browser: Browser; verdict: Verdict };

/** Set by the browser on a Mac User-Agent with a touch screen: an iPad (components/shell/TouchHint.tsx). */
export const TOUCH_COOKIE = "sc_touch";

const PHONE = /\b(iPhone|iPad|iPod|Android|Mobile|Mobi|Silk|Kindle|webOS|BlackBerry|IEMobile|Opera Mini)\b/i;

function browserOf(ua: string): Browser {
  if (/\b(Firefox|FxiOS)\//.test(ua)) return "firefox";
  if (/\b(Edg|EdgA|EdgiOS)\//.test(ua)) return "edge";
  if (/\b(OPR|Vivaldi|Brave|YaBrowser|SamsungBrowser)\//.test(ua) && /\b(Chrome|Chromium)\//.test(ua)) return "chromium";
  if (/\b(Chrome|Chromium|CriOS|HeadlessChrome)\//.test(ua)) return "chrome";
  if (/\bVersion\/[\d.]+.*\bSafari\//.test(ua)) return "safari";
  return "other";
}

/** `touchMac`: a Mac User-Agent on a touch screen, which is an iPad. */
export function classify(userAgent: string | null | undefined, { touchMac = false }: { touchMac?: boolean } = {}): Visitor {
  const ua = userAgent ?? "";
  const browser = browserOf(ua);
  const device: Device = PHONE.test(ua) || (touchMac && /\bMacintosh\b/.test(ua)) ? "phone" : "laptop";
  if (device === "phone") return { device, browser, verdict: "ok" };
  if (browser === "firefox" || browser === "other") return { device, browser, verdict: "blocked" };
  return { device, browser, verdict: browser === "safari" ? "safari" : "ok" };
}

/** The visitor, from a request's headers (User-Agent and TOUCH_COOKIE). */
export function visitorFromHeaders(headers: Headers): Visitor {
  const touch = (headers.get("cookie") ?? "").split(/;\s*/).includes(`${TOUCH_COOKIE}=1`);
  return classify(headers.get("user-agent"), { touchMac: touch });
}
