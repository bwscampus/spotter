import { describe, expect, it } from "vitest";
import { TOUCH_COOKIE, classify, visitorFromHeaders } from "@/lib/device";

// Who gets in (SPEC, Sign-In Screen; Jed, Dec 2), from real User-Agent strings.

export const UA = {
  chromeMac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36",
  chromeWindows: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36",
  edge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0",
  opera: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 OPR/125.0.0.0",
  vivaldi: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Vivaldi/7.6",
  safariMac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15",
  firefoxMac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:145.0) Gecko/20100101 Firefox/145.0",
  firefoxWindows: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:145.0) Gecko/20100101 Firefox/145.0",
  unknown: "SomeBrowser/1.0 (X11; Linux x86_64)",
  iPhoneSafari: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1",
  iPhoneChrome: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/141.0.0.0 Mobile/15E148 Safari/604.1",
  androidChrome: "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36",
  androidFirefox: "Mozilla/5.0 (Android 15; Mobile; rv:145.0) Gecko/145.0 Firefox/145.0",
  samsung: "Mozilla/5.0 (Linux; Android 15; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36",
  iPadOld: "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
};

describe("laptops", () => {
  it.each([
    ["Chrome on a Mac", UA.chromeMac, "chrome"],
    ["Chrome on Windows", UA.chromeWindows, "chrome"],
    ["Edge", UA.edge, "edge"],
    ["Opera (Chrome's engine)", UA.opera, "chromium"],
    ["Vivaldi (Chrome's engine)", UA.vivaldi, "chromium"],
  ])("%s gets in", (_name, ua, browser) => {
    expect(classify(ua)).toEqual({ device: "laptop", browser, verdict: "ok" });
  });

  it("Safari gets in, flagged for the mic check", () => {
    expect(classify(UA.safariMac)).toEqual({ device: "laptop", browser: "safari", verdict: "safari" });
  });

  it.each([
    ["Firefox on a Mac", UA.firefoxMac],
    ["Firefox on Windows", UA.firefoxWindows],
    ["an unknown browser", UA.unknown],
    ["no User-Agent at all", ""],
  ])("%s sees Use Chrome or Edge", (_name, ua) => {
    expect(classify(ua).verdict).toBe("blocked");
  });
});

describe("phones and tablets are never blocked", () => {
  it.each([
    ["Safari on an iPhone", UA.iPhoneSafari],
    ["Chrome on an iPhone", UA.iPhoneChrome],
    ["Chrome on Android", UA.androidChrome],
    ["Firefox on Android", UA.androidFirefox],
    ["Samsung Internet", UA.samsung],
    ["an older iPad", UA.iPadOld],
  ])("%s", (_name, ua) => {
    expect(classify(ua)).toMatchObject({ device: "phone", verdict: "ok" });
  });

  it("an iPad asking for the desktop site (a Mac User-Agent with a touch screen) is a tablet, in Safari or Firefox", () => {
    expect(classify(UA.safariMac, { touchMac: true })).toMatchObject({ device: "phone", verdict: "ok" });
    expect(classify(UA.firefoxMac, { touchMac: true })).toMatchObject({ device: "phone", verdict: "ok" });
  });

  it("the touch hint doesn't turn Windows into a tablet", () => {
    expect(classify(UA.firefoxWindows, { touchMac: true }).verdict).toBe("blocked");
  });
});

describe("visitorFromHeaders", () => {
  it("reads the User-Agent and the touch cookie", () => {
    expect(visitorFromHeaders(new Headers({ "user-agent": UA.safariMac })).verdict).toBe("safari");
    expect(visitorFromHeaders(new Headers({ "user-agent": UA.safariMac, cookie: `a=b; ${TOUCH_COOKIE}=1` })).device).toBe("phone");
    expect(visitorFromHeaders(new Headers({ "user-agent": UA.safariMac, cookie: `${TOUCH_COOKIE}=10` })).device).toBe("laptop");
  });
});
