import { describe, expect, it } from "vitest";
import { devPagesAllowed } from "@/lib/devPages";
import { canDrawLiquidGlass } from "@/lib/glass";

const UA = {
  chromeMac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36",
  edge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0",
  safari: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15",
  firefox: "Mozilla/5.0 (Macintosh; Intel Mac OS X 15.1; rv:145.0) Gecko/20100101 Firefox/145.0",
  chromeIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/141.0 Mobile/15E148 Safari/604.1",
};

describe("liquid glass", () => {
  it("is drawn in Chrome and Edge", () => {
    expect(canDrawLiquidGlass(UA.chromeMac)).toBe(true);
    expect(canDrawLiquidGlass(UA.edge)).toBe(true);
  });

  it("falls back to frosted glass in Safari, Firefox and Chrome on iPhone", () => {
    expect(canDrawLiquidGlass(UA.safari)).toBe(false);
    expect(canDrawLiquidGlass(UA.firefox)).toBe(false);
    expect(canDrawLiquidGlass(UA.chromeIos)).toBe(false);
  });
});

describe("/dev pages", () => {
  it("show while developing and on testrun2", () => {
    expect(devPagesAllowed({ NODE_ENV: "development" })).toBe(true);
    expect(devPagesAllowed({ NODE_ENV: "production", RAILWAY_ENVIRONMENT_NAME: "testrun2" })).toBe(true);
  });

  it("stay hidden on production, and wherever the environment can't be told", () => {
    expect(devPagesAllowed({ NODE_ENV: "production", RAILWAY_ENVIRONMENT_NAME: "production" })).toBe(false);
    expect(devPagesAllowed({ NODE_ENV: "production" })).toBe(false);
    expect(devPagesAllowed({})).toBe(false);
  });
});
