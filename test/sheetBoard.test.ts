import { LayoutPicker } from "@/components/live/LayoutPicker";
import { layoutsFor } from "@/lib/live/layouts";
// @vitest-environment jsdom
import { deflateSync } from "node:zlib";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { fakeGame } from "@/app/dev/styleguide/fakeGames";
import { SheetStories } from "@/components/live/layouts/SheetStories";
import { TemplateBoard } from "@/components/live/layouts/TemplateBoard";
import { fitStories, lightStories } from "@/components/live/stories";
import { cleanSheet, rowsFor, sheetName, storyLines, type Sheet } from "@/lib/live/sheet";
import { cleanTemplate, storiesBelow, templateSummary, type BoardTemplate } from "@/lib/live/template";
import { PRACTICE_BOARD } from "@/lib/practice/liveTeams";
import { pdfFonts } from "@/lib/upload/pdfFonts";

// An uploaded sheet drawn as itself (Jed, Dec 7).

const SHEET: Sheet = {
  rows: true,
  cells: [
    { kind: "number", width: 9 },
    { kind: "name", width: 28 },
    { kind: "position", width: 5 },
    { kind: "notes", width: 24 },
    { kind: "stats", width: 27 },
  ],
  blanks: ["Fouls", "3PTM"],
  stories: "bottom",
  sounds: true,
  fill: true,
  fonts: { title: "archivo-black", number: "archivo-black", name: "verdana", notes: "verdana", stories: "comfortaa" },
};
const BOARD: BoardTemplate = {
  sport: "basketball",
  stats: [],
  columns: 2,
  order: "number",
  units: false,
  notes: "small",
  lines: "heavy",
  corners: "square",
  type: "bold",
  density: "tight",
  sheet: SHEET,
};

describe("cleanSheet", () => {
  it("keeps a good sheet as it is, through the saved template too", () => {
    expect(cleanSheet(SHEET)).toEqual(SHEET);
    expect(cleanTemplate(BOARD)).toEqual(BOARD);
  });

  it("always has a number and a name, and drops what it doesn't know", () => {
    const sheet = cleanSheet({
      cells: [{ kind: "photo", width: 10 }, { kind: "notes", width: 900 }, null],
      fonts: { name: "wingdings" },
      blanks: ["<b>", "Fouls", "Fouls"],
    });
    expect(sheet?.cells.map((c) => [c.kind, c.width])).toEqual([
      ["number", 8],
      ["name", 30],
      ["notes", 60],
    ]);
    expect([sheet?.fonts.name, sheet?.blanks, sheet?.stories, sheet?.rows]).toEqual(["plain", ["Fouls"], "none", false]);
    expect(cleanSheet("rows")).toBeNull();
  });
});

describe("the sheet's rows and names", () => {
  it("a football roster runs in columns of only what fits", () => {
    expect(rowsFor(SHEET, 14)).toEqual({ columns: 1, cells: SHEET.cells });
    expect(rowsFor(SHEET, 30).cells.map((c) => c.kind)).toEqual(["number", "name", "position"]);
    expect(rowsFor(SHEET, 60).cells.map((c) => c.kind)).toEqual(["number", "name"]);
  });

  it("shows the sound-it-out spelling only when the sheet does", () => {
    const player = { first: "Aiden", last: "Kowalczyk", respelling: "koh-VAHL-chik" };
    expect(sheetName(player, true)).toEqual({ first: "Aiden", last: "Koh-Vahl-Chik", respelled: true });
    expect(sheetName(player, false)).toEqual({ first: "Aiden", last: "Kowalczyk", respelled: false });
    expect(sheetName({ ...player, respelling: null }, true).last).toBe("Kowalczyk");
  });

  it("keeps storylines to a few lines", () => {
    expect(storyLines(["Short", "x".repeat(70)])).toBe(3);
    expect(storyLines(Array(20).fill("Short"))).toBe(5);
  });
});

describe("a one-word pronunciation", () => {
  it("of the first name leaves the last name as it is", () => {
    expect(sheetName({ first: "Rashad", last: "Bellamy", respelling: "rah-SHAHD" }, true)).toEqual({ first: "Rah-Shahd", last: "Bellamy", respelled: true });
    expect(sheetName({ first: "Owen", last: "Szczepanski", respelling: "sheh-PAN-skee" }, true).last).toBe("Sheh-Pan-Skee");
  });
});

describe("the drawn sheet", () => {
  const html = (template: BoardTemplate, paper = false) =>
    renderToStaticMarkup(createElement(TemplateBoard, { away: PRACTICE_BOARD.away, home: PRACTICE_BOARD.home, template, paper }));

  it("has a row for each player, in the teams' colors and the sheet's fonts", () => {
    const out = html(BOARD);
    for (const team of [PRACTICE_BOARD.away, PRACTICE_BOARD.home]) {
      expect(out).toContain(team.color);
      for (const p of team.players) expect(out).toContain(`data-player="${p.id}"`);
    }
    for (const font of ["Archivo Black", "Verdana", "Comfortaa"]) expect(out).toContain(font);
  });

  it("puts season stats in the blank columns on screen, and leaves them blank on paper", () => {
    expect(html(BOARD)).not.toContain(">Fouls<");
    expect(html(BOARD)).toContain('truncate">PPG<');
    expect(html(BOARD, true)).toContain(">Fouls<");
    expect(html(BOARD, true)).not.toContain('truncate">PPG<');
  });

  it("prints the sheet's own stats beside its blank columns", () => {
    const out = html({ ...BOARD, stats: ["PPG"] }, true);
    expect(out).toContain('truncate">PPG<');
    expect(out).toContain(">Fouls<");
  });

  it("never puts the drawn board's buttons inside the picker's button", () => {
    const boards = [{ id: "00000000-0000-4000-8000-000000000001", name: "Girls hoops", template: BOARD }];
    const out = renderToStaticMarkup(
      createElement(LayoutPicker, {
        sportLabel: "Basketball",
        layouts: layoutsFor("basketball", boards),
        game: { ...fakeGame("basketball"), boards },
        onPick: () => undefined,
        myBoard: "/my-board",
      }),
    );
    expect(out).toContain("Girls hoops");
    expect(out).not.toMatch(/<button(?:(?!<\/button>)[^])*<button/);
  });

  it("leaves out none of a team's 12 storylines along the bottom, in smaller type", () => {
    const team = { school: "Falcons", mascot: "", coach: "", record: "", color: "#123456" } as unknown as Parameters<typeof SheetStories>[0]["team"];
    const stories = Array.from({ length: 12 }, (_, i) => ({ key: `k${i}`, headline: `Story ${i} here` })) as unknown as Parameters<
      typeof SheetStories
    >[0]["stories"];
    const drawn = (n: number) => renderToStaticMarkup(createElement(SheetStories, { team, sheet: SHEET, stories: stories.slice(0, n) }));
    expect(drawn(12).match(/<li/g)).toHaveLength(12);
    expect(drawn(12)).toContain("data-whole");
    expect(drawn(3)).not.toContain("data-whole");
  });

  it("lights a player's storylines along the bottom however many there are, and never marks one of a whole list as cut", () => {
    const team = { school: "Falcons", mascot: "", coach: "", record: "", color: "#123456" } as unknown as Parameters<typeof SheetStories>[0]["team"];
    const stories = Array.from({ length: 12 }, (_, i) => ({ key: `k${i}`, headline: `Story ${i} here`, playerId: `p${i}` })) as unknown as Parameters<
      typeof SheetStories
    >[0]["stories"];
    const root = document.createElement("div");
    root.innerHTML = renderToStaticMarkup(createElement(SheetStories, { team, sheet: SHEET, stories }));
    lightStories(root, ["p11"]);
    fitStories(root);
    expect([...root.querySelectorAll("[data-lit]")].map((el) => el.textContent)).toEqual(["Story 11 here"]);
    expect(root.querySelector("[data-cut], [data-last]")).toBeNull();
  });

  it("has storylines along the bottom only when the sheet does", () => {
    expect(html(BOARD)).toContain("data-story=");
    expect(storiesBelow(BOARD)).toBe(true);
    for (const stories of ["side", "none"] as const) {
      const other = { ...BOARD, sheet: { ...SHEET, stories } };
      expect(html(other)).not.toContain("data-story=");
      expect(storiesBelow(other)).toBe(false);
    }
  });

  it("says what it copied", () => {
    expect(templateSummary(BOARD)).toEqual([
      "Fouls, 3PTM: season stats on screen, blank when you print",
      "A row for each player, in number order",
      "Names spelled the way they sound",
      "Storylines along the bottom",
      "Heavy lines and your sheet's fonts",
      "Colors: each team's own",
    ]);
  });
});

describe("pdfFonts", () => {
  it("finds font names, plain and in compressed object streams", () => {
    const plain = Buffer.from("%PDF-1.7 /BaseFont /ABCDEF+ArchivoBlack-Regular ");
    const packed = Buffer.concat([Buffer.from("<< /Type /ObjStm >> stream\n"), deflateSync("<< /FontName /Comfortaa-Bold >>"), Buffer.from("\nendstream")]);
    expect(pdfFonts(Buffer.concat([plain, packed]))).toEqual(["ArchivoBlack-Regular", "Comfortaa-Bold"]);
  });

  it("finds none in a broken file", () => {
    expect(pdfFonts(Buffer.from("/ObjStm stream garbage"))).toEqual([]);
    expect(pdfFonts(new Uint8Array(0))).toEqual([]);
  });
});
