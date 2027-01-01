// @vitest-environment jsdom
import { compared, quarters } from "@/lib/live/prep/compare";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FAKE_SPORTS, fakeGame, type FakeSport } from "@/app/dev/styleguide/fakeGames";
import { PrintSheets } from "@/components/print/PrintSheets";
import { moved, orderOf, startingSections } from "@/lib/live/prep/sections";
import { layoutSheets, partnerColumns, PRINT_FOOTER, teamPage, type PrintGame } from "@/lib/print/sheets";
import { storiesOn } from "@/lib/storylines/types";
import { printWhen } from "@/lib/print/when";

// Printing a game (SPEC, Print and Sharing; Jed, Dec 22): one landscape page a
// team in the saved view and order, every storyline and every stat. That a
// page never overflows is e2e/print.spec.ts. Every name is made up.

const game = (sport: FakeSport, layout: "boxes" | "rows" = "boxes"): PrintGame => ({ ...fakeGame(sport, layout), matchup: "Away at Home", when: "Friday" });
const page = (printed: PrintGame, kind: "mine" | "partner" = "mine") => {
  document.body.innerHTML = renderToStaticMarkup(createElement(PrintSheets, { game: printed, kind }));
  return document.body;
};
const text = (el: Element | null) => (el?.textContent ?? "").replace(/\s+/g, " ");

describe("the board on paper", () => {
  for (const sport of FAKE_SPORTS)
    for (const view of ["boxes", "rows"] as const)
      it(`${sport}, ${view}: one page a team, its own storylines numbered, the matchup, and every player`, () => {
        const printed = game(sport, view);
        const root = page(printed);
        const sheets = [...root.querySelectorAll<HTMLElement>("[data-sheet]")];
        expect(sheets).toHaveLength(2);
        sheets.forEach((sheet, i) => {
          const team = [printed.away, printed.home][i];
          expect([sheet.style.width, sheet.style.height]).toEqual(["11in", "8.5in"]);
          expect(sheet.querySelector("[data-view]")!.getAttribute("data-view")).toBe(view);
          const told = storiesOn(printed.rail, team.side);
          expect(told).toHaveLength(12);
          const list = [...sheet.querySelectorAll("ol[data-print-stories] > li")].map(text);
          expect(list).toHaveLength(told.length);
          told.forEach((story, n) => expect(list[n]).toContain(story.headline));
          // The two teams compared, and the score by quarter when a file had it (Jed, Dec 30).
          const { rows } = compared(printed.away, printed.home, sport);
          expect(rows.length).toBeGreaterThan(1);
          for (const row of rows) expect(text(sheet.querySelector(".pb-matchup"))).toContain(`${row.label}${row.away}${row.home}`);
          expect(sheet.querySelectorAll("[data-quarters]")).toHaveLength(quarters(printed.away, printed.home, sport).length);
          const ids = new Set([...sheet.querySelectorAll("[data-print-player]")].map((el) => el.getAttribute("data-print-player")));
          expect([...ids].sort()).toEqual(team.players.map((p) => p.id).sort());
          // Nothing to fill in, and no picture of a number.
          expect(sheet.querySelector("input, textarea, svg, canvas, img, [contenteditable]")).toBeNull();
          expect(text(sheet)).not.toMatch(/tonight|fouls|pitch count/i);
        });
      });

  it("shows every stat an open player has, and never a dash or an empty number for one we don't", () => {
    const [starters] = teamPage(game("basketball"), "away");
    expect(starters.players[0].tables[0].rows.map((row) => row.name)).toEqual(["Season", "Last 5", "Last game", "Totals"]);
    for (const cell of page(game("football")).querySelectorAll(".pp-stats td")) expect(text(cell)).not.toMatch(/^[-–—]$|NaN|undefined/);
  });

  it("puts a player's storyline with them, under its number in the list", () => {
    const printed = game("basketball");
    const told = storiesOn(printed.rail, "away");
    const n = told.findIndex((story) => story.playerId);
    const player = teamPage(printed, "away")
      .flatMap((section) => section.players)
      .find((entry) => entry.player.id === told[n].playerId)!;
    expect(player.stories[0]).toEqual({ number: n + 1, headline: told[n].headline });
  });

  it("prints in the order the announcer dragged, and renumbers the batting order", () => {
    const printed = game("baseball");
    const sections = startingSections(printed.away.players, "baseball");
    const last = sections[0].players.at(-1)!;
    const away = orderOf(moved(sections, last.id, { section: "order", index: 0 }));
    const [order] = teamPage({ ...printed, orders: { away, home: null } }, "away");
    expect(order.players[0].player.id).toBe(last.player.id);
    expect(order.players.map((p) => p.spot)).toEqual(order.players.map((_, i) => i + 1));
  });

  it("prints a two-way player in both sections, and offensive linemen last", () => {
    const sections = teamPage(game("football"), "away");
    expect(sections.filter((s) => s.players.some((p) => p.player.id === "l-22")).map((s) => s.key)).toEqual(["wr", "back"]);
    expect(sections.at(-1)!.key).toBe("line");
  });

  it("prints a sport with number rows too", () => {
    const { away, home } = game("basketball");
    expect(page({ ...game("basketball"), sport: "lacrosse", layout: "a", away, home }).querySelectorAll("[data-print-player]")).toHaveLength(
      away.players.length + home.players.length,
    );
  });
});

describe("layoutSheets", () => {
  it("prints an uploaded board on one sheet, and one per possession for football, away first", () => {
    expect(layoutSheets(game("basketball"))).toHaveLength(1);
    const football = game("football");
    expect(layoutSheets(football).map((sheet) => sheet.away.id)).toEqual([football.away.id, football.home.id]);
  });
});

describe("the partner sheet", () => {
  it("gives both rosters by number with every pinned storyline", () => {
    const printed = game("basketball");
    const [away, home] = partnerColumns(printed);
    expect([away.team.side, home.team.side]).toEqual(["away", "home"]);
    const numbers = away.players.map((p) => Number(p.jersey));
    expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
    const root = page(printed, "partner");
    expect(root.querySelectorAll("[data-sheet]")).toHaveLength(1);
    for (const story of printed.rail) expect(text(root)).toContain(story.headline);
  });
});

describe("printWhen", () => {
  it("gives the day and time in the game's own zone", () => {
    expect(printWhen({ startsAt: new Date("2026-12-12T01:00:00Z"), timeZone: "America/Chicago", date: "2026-12-11" })).toBe("Friday, December 11, 7:00 PM");
  });

  it("gives the date alone for a game with no start time, and nothing without a date", () => {
    expect(printWhen({ startsAt: null, timeZone: null, date: "2026-12-11" })).toBe("Friday, December 11");
    expect(printWhen({ startsAt: null, timeZone: null, date: null })).toBe("");
  });
});

it("names StatCast and its address in the footer", () => {
  expect(PRINT_FOOTER).toBe("Made with StatCast · thestatcast.com");
});
