import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BarMenu } from "@/components/live/BarMenu";
import { ConnectionStatus } from "@/components/live/ConnectionStatus";
import { applyResult, EMPTY_TRANSCRIPT, TranscriptLine } from "@/components/live/TranscriptLine";

// The live screen's two bars (Jed, Oct 3): every control in one thin bar at
// the top, the cards' stage under it, and at the bottom the raw transcript.
// Made-up names only.

const LIVE_SCREEN = readFileSync(new URL("../components/live/LiveScreen.tsx", import.meta.url), "utf8");

/** The live screen's game layout, from the top bar to the end of the bottom one. */
const layout = LIVE_SCREEN.slice(LIVE_SCREEN.indexOf("{/* Every control"));
const top = layout.slice(0, layout.indexOf("</header>"));
const bottom = layout.slice(layout.indexOf("<footer "), layout.indexOf("</footer>"));

describe("the live screen's layout", () => {
  it("has every control in the top bar, above the cards", () => {
    for (const control of ["<ListenButton", "<ConnectionStatus", "<LevelMeter", 'label="Audio"', "<RefreshRosters", "End game", 'label="⋯"']) {
      expect(top, control).toContain(control);
    }
    expect(layout.indexOf("</header>")).toBeLessThan(layout.indexOf("<NameDisplay"));
  });

  it("has one bar at the bottom, below the cards: the transcript", () => {
    expect(LIVE_SCREEN.match(/<footer /g)).toHaveLength(1);
    expect(layout.indexOf("<footer ")).toBeGreaterThan(layout.indexOf("<NameDisplay"));
    expect(bottom.indexOf("<TranscriptLine")).toBeGreaterThan(-1);
    expect(bottom).not.toMatch(/<ListenButton|<BarMenu|End game/);
  });

  it("has no recent names, no Log panel and nothing of live stats", () => {
    expect(LIVE_SCREEN).not.toContain("RecentMatches");
    expect(LIVE_SCREEN).not.toContain("LogPanel");
    expect(LIVE_SCREEN).not.toMatch(/statsPanel|statsMenu|statsLatest|LiveStatsBridge/);
  });
});

describe("the bar's pieces", () => {
  it("a menu shows only its button until it is opened, with a dot when something inside needs a look", () => {
    const html = renderToStaticMarkup(createElement(BarMenu, { label: "Audio", title: "Audio settings", warn: true }, "inside"));
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain("inside");
    expect(html).toContain("bg-amber-500");
  });

  it("the speech recognition status is a dot and a word, with the detail on hover", () => {
    const html = renderToStaticMarkup(
      createElement(ConnectionStatus, { state: { status: "open" } as never, micOn: true, hasApiKey: true }),
    );
    expect(html).toContain(">LIVE<");
    expect(html).toContain('title="Speech recognition: Hearing you"');
  });

  it("the transcript keeps more words, two lines' worth, newest last, read from the left", () => {
    let transcript = EMPTY_TRANSCRIPT;
    for (let i = 0; i < 120; i++) transcript = applyResult(transcript, `word${i}`, true);
    expect(transcript.final.length).toBeGreaterThan(300);
    expect(transcript.final.endsWith("word119")).toBe(true);
    const html = renderToStaticMarkup(createElement(TranscriptLine, { transcript }));
    expect(html).toContain("h-10");
    expect(html).toContain("word119");
    expect(html).not.toContain("text-right");
  });
});
