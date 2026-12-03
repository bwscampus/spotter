import { describe, expect, it } from "vitest";
import { MODE_KEY, NO_FLASH_SCRIPT, isDisplayMode } from "@/lib/displayMode";

/** Runs the no-flash script against a stand-in page and browser storage. */
function run(stored: string | null, throws = false): string | undefined {
  const dataset: Record<string, string> = {};
  const localStorage = {
    getItem: (key: string) => {
      if (throws) throw new Error("blocked");
      return key === MODE_KEY ? stored : null;
    },
  };
  new Function("localStorage", "document", NO_FLASH_SCRIPT)(localStorage, { documentElement: { dataset } });
  return dataset.mode;
}

describe("display mode", () => {
  it("knows its two modes", () => {
    expect(isDisplayMode("light")).toBe(true);
    expect(isDisplayMode("night")).toBe(true);
    expect(isDisplayMode("dark")).toBe(false);
  });

  it("the no-flash script turns on Night booth only when the browser remembers it", () => {
    expect(run("night")).toBe("night");
    expect(run("light")).toBeUndefined();
    expect(run(null)).toBeUndefined();
  });

  it("the no-flash script never throws, even when storage is blocked", () => {
    expect(() => run("night", true)).not.toThrow();
  });
});
