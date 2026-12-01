import { readFileSync } from "node:fs";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { BoardTopBar, type BoardStatus } from "@/components/board/BoardTopBar";

// The board's top bar (build phase 2, design: GameBoard): one row with the
// listening status, the game, four tabs, Flip possession, the listen button,
// Full screen, the Game menu and End game. Made-up schools.

vi.mock("next/font/google", () => {
  const face = () => ({ className: "font", variable: "--font", style: { fontFamily: "font" } });
  return { IBM_Plex_Sans: face, IBM_Plex_Mono: face, IBM_Plex_Sans_Condensed: face, Atkinson_Hyperlegible_Next: face };
});

function bar(extra: Partial<Parameters<typeof BoardTopBar>[0]> = {}): string {
  return renderToStaticMarkup(
    h(BoardTopBar, {
      status: "idle" as BoardStatus,
      title: "Valley Ridge at Harbor Prep",
      practice: false,
      tab: "board",
      onTab: () => {},
      canFlip: true,
      onFlip: () => {},
      listening: false,
      listenDisabled: false,
      onListen: () => {},
      isFullScreen: false,
      onFullScreen: () => {},
      onEndGame: () => {},
      menuOpen: false,
      onMenuOpen: () => {},
      menu: "the menu",
      ...extra,
    }),
  );
}

describe("the board's top bar", () => {
  it("says whether it is listening, in words", () => {
    expect(bar({ status: "idle" })).toContain("Not listening");
    expect(bar({ status: "listening", listening: true })).toContain("Listening");
    expect(bar({ status: "reconnecting" })).toContain("Reconnecting");
  });

  it("has the four tabs, with Board picked", () => {
    const html = bar();
    for (const tab of ["Board", "Roster", "Schedule", "Notes"]) expect(html).toContain(`>${tab}</button>`);
    expect(html).toMatch(/id="board-tab-board" aria-selected="true"/);
  });

  it("the listen button says what pressing it does", () => {
    expect(bar({ listening: false })).toContain("Start listening");
    expect(bar({ listening: true })).toContain("Stop listening");
    expect(bar({ listenDisabled: true })).toMatch(/aria-pressed="false" disabled=""/);
  });

  it("Full screen is a labeled button, and says Exit once in it", () => {
    expect(bar({ isFullScreen: false })).toContain("Full screen");
    expect(bar({ isFullScreen: true })).toContain("Exit full screen");
  });

  it("offers Flip possession only where there is a possession to flip", () => {
    expect(bar({ canFlip: true })).toContain("Flip possession");
    expect(bar({ canFlip: false })).not.toContain("Flip possession");
  });

  it("has End game and the Game menu, and no End game in practice", () => {
    const html = bar();
    expect(html).toContain(">End game</button>");
    expect(html).toMatch(/aria-expanded="false" aria-haspopup="true"[^>]*>Game/);
    expect(html).not.toContain("the menu");
    expect(bar({ menuOpen: true })).toContain("the menu");
    const practice = bar({ practice: true, onEndGame: undefined });
    expect(practice).toContain("PRACTICE");
    expect(practice).not.toContain("End game");
  });

  it("is real buttons throughout", () => {
    const html = bar();
    expect(html).not.toMatch(/<div[^>]*onclick/i);
    expect((html.match(/<button type="button"/g) ?? []).length).toBeGreaterThanOrEqual(8);
  });

  it("stays on one row: the title is the part that shortens", () => {
    const source = readFileSync("components/board/BoardTopBar.tsx", "utf8");
    expect(source).not.toContain("flex-wrap items-center gap-x");
    expect(source).toContain("min-w-0 flex-shrink truncate");
  });
});
