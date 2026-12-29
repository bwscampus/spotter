// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { boardFor, builtInBoard } from "@/components/live/layouts";
import { TemplateBoard } from "@/components/live/layouts/TemplateBoard";
import { suggestedName } from "@/components/myBoard/MyBoard";
import { createOpenRouterClient } from "@/lib/ai/openrouter";
import { isLayoutKey, isMine, layoutsFor, mineKey, savedLayout } from "@/lib/live/layouts";
import { cleanBoardName, cleanTemplate, templateStats, templateSummary, type BoardTemplate, type SavedBoard } from "@/lib/live/template";
import { PRACTICE_BOARD } from "@/lib/practice/liveTeams";
import { readTemplate, TEMPLATE_SCHEMA, TEMPLATE_SYSTEM_PROMPT } from "@/lib/upload/template";

// Upload your own board (Jed, Dec 7: several, each named; "StatCast should use team
// colors no matter what"): the template's checks, the model's schema and
// answers with a fake OpenRouter, and the board it draws.

// jsdom has no file: URL for this file, so from the repo root.
const fixture = (name: string) => new Uint8Array(readFileSync(join(process.cwd(), "test/fixtures/uploads", name)));

const LOOK: BoardTemplate = {
  sport: "basketball",
  stats: ["PPG", "RPG", "FG%"],
  columns: 3,
  order: "number",
  units: false,
  notes: "small",
  lines: "heavy",
  corners: "square",
  type: "condensed",
  density: "tight",
};

function fakeOpenRouter(reply: unknown) {
  const fetcher = vi.fn(async () =>
    typeof reply === "number"
      ? new Response("{}", { status: reply })
      : Response.json({
          choices: [{ finish_reason: "stop", message: { content: JSON.stringify(reply) } }],
          usage: { prompt_tokens: 1000, completion_tokens: 200, cost: 0.01 },
        }),
  );
  return { client: createOpenRouterClient("test-key", fetcher as unknown as typeof fetch), fetcher };
}

describe("cleanTemplate", () => {
  it("keeps a good template as it is", () => {
    expect(cleanTemplate(LOOK)).toEqual(LOOK);
  });

  it("refuses what isn't one of the choices", () => {
    for (const bad of [
      null,
      [],
      "board",
      { ...LOOK, sport: "cricket" },
      { ...LOOK, lines: "dotted" },
      { ...LOOK, columns: "3" },
      { ...LOOK, columns: Number.NaN },
    ]) {
      expect(cleanTemplate(bad), JSON.stringify(bad)).toBeNull();
    }
  });

  it("brings columns inside 2 to 6", () => {
    expect(cleanTemplate({ ...LOOK, columns: 1 })?.columns).toBe(2);
    expect(cleanTemplate({ ...LOOK, columns: 11 })?.columns).toBe(6);
    expect(cleanTemplate({ ...LOOK, columns: 4.4 })?.columns).toBe(4);
  });

  it("trims stat labels, drops repeats and odd ones, and keeps at most 8", () => {
    const stats = [" PPG ", "ppg", "RPG", "<script>", "", "A very long stat label", "1", "2", "3", "4", "5", "6", "7"];
    expect(cleanTemplate({ ...LOOK, stats })?.stats).toEqual(["PPG", "RPG", "1", "2", "3", "4", "5", "6"]);
  });

  it("keeps offense and defense apart only for football", () => {
    expect(cleanTemplate({ ...LOOK, units: true })?.units).toBe(false);
    expect(cleanTemplate({ ...LOOK, sport: "football", units: true })?.units).toBe(true);
  });

  it("drops anything else the answer held, colors above all", () => {
    expect(cleanTemplate({ ...LOOK, color: "#ff0000", school: "Somewhere High" })).toEqual(LOOK);
  });
});

describe("the template's stats", () => {
  const player = { lead: [{ label: "PTS", value: "18.2" }], more: [{ label: "REB", value: "6.1" }] };
  it("matches labels other boards use, and shows – for a stat the player has no number for", () => {
    expect(templateStats(player, ["PPG", "RPG", "FG%"])).toEqual([
      { label: "PPG", value: "18.2", scoring: undefined },
      { label: "RPG", value: "6.1", scoring: undefined },
      { label: "FG%", value: "–", scoring: undefined },
    ]);
  });

  it("says what it copied in plain words, colors always the teams'", () => {
    expect(templateSummary(LOOK)).toEqual([
      "Stats: PPG, RPG, FG%",
      "3 players across, in number order",
      "A small notes box for each player",
      "Heavy lines, square corners, condensed names, tight spacing",
      "Colors: each team's own",
    ]);
  });
});

describe("the model's schema", () => {
  it("is strict, nothing nullable, and well under 16 fields", () => {
    const props = Object.values(TEMPLATE_SCHEMA.properties) as { type: string }[];
    expect(props.length).toBeLessThanOrEqual(16);
    expect(TEMPLATE_SCHEMA.required).toEqual(Object.keys(TEMPLATE_SCHEMA.properties));
    expect(TEMPLATE_SCHEMA.additionalProperties).toBe(false);
    for (const p of props) expect(Array.isArray(p.type)).toBe(false);
  });

  it("never asks for colors or names", () => {
    expect(Object.keys(TEMPLATE_SCHEMA.properties).some((k) => /color|name|school/i.test(k))).toBe(false);
    expect(TEMPLATE_SYSTEM_PROMPT).toContain("Never describe colors");
  });
});

describe("readTemplate", () => {
  it("answers the board's layout from a photo", async () => {
    const { client, fetcher } = fakeOpenRouter({ is_board: true, ...LOOK, color: "red" });
    const read = await readTemplate(fixture("hs-football-roster.png"), { client });
    expect(read.result).toEqual({ ok: true, template: LOOK });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(read.totals.costUsd).toBeCloseTo(0.01);
  });

  it("says when the file isn't a board", async () => {
    const { client } = fakeOpenRouter({ is_board: false, ...LOOK });
    expect((await readTemplate(fixture("hs-football-roster.png"), { client })).result).toEqual({ ok: false, code: "not_a_board" });
  });

  it("takes only pictures and PDFs, and never calls the model for anything else", async () => {
    const { client, fetcher } = fakeOpenRouter({ is_board: true, ...LOOK });
    expect((await readTemplate(fixture("hs-football-roster.csv"), { client })).result).toEqual({ ok: false, code: "unsupported_type" });
    expect((await readTemplate(new Uint8Array(0), { client })).result).toEqual({ ok: false, code: "empty_file" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("says the read failed when the model does", async () => {
    const { client } = fakeOpenRouter(503);
    expect((await readTemplate(fixture("hs-football-roster.png"), { client })).result.ok).toBe(false);
  });
});

describe("your board among the layouts", () => {
  const ID = "00000000-0000-4000-8000-000000000001";
  const KEY = mineKey(ID);
  const boards: SavedBoard[] = [
    { id: ID, name: "Playoff boxes", template: LOOK },
    { id: "00000000-0000-4000-8000-000000000002", name: "Sheet", template: { ...LOOK, columns: 4 } },
  ];

  it("offers each by its name, only while you have it", () => {
    expect(layoutsFor("basketball").some((l) => isMine(l.key))).toBe(false);
    expect(
      layoutsFor("basketball", boards)
        .filter((l) => isMine(l.key))
        .map((l) => l.name),
    ).toEqual(["Playoff boxes", "Sheet"]);
    expect(isLayoutKey("basketball", KEY)).toBe(false);
    expect(isLayoutKey("basketball", KEY, boards)).toBe(true);
    expect(savedLayout({ basketball: KEY }, "basketball")).toBe("boxes");
    expect(savedLayout({ basketball: mineKey("00000000-0000-4000-8000-000000000009") }, "basketball", boards)).toBeNull();
    expect(savedLayout({ basketball: KEY }, "basketball", boards)).toBe(KEY);
    expect(isMine("mine:' or true")).toBe(false);
  });

  it("draws the one its key names, for its own sport, and the built-in board anywhere else", () => {
    expect(boardFor("basketball", KEY, boards)).not.toBe(builtInBoard("basketball"));
    expect(boardFor("basketball", KEY, boards)).toBe(boardFor("basketball", KEY, boards));
    expect(boardFor("basketball", mineKey(boards[1].id), boards)).not.toBe(boardFor("basketball", KEY, boards));
    expect(boardFor("volleyball", KEY, boards)).toBe(builtInBoard("volleyball"));
    expect(boardFor("basketball", KEY, [])).toBe(builtInBoard("basketball"));
    expect(boardFor("basketball", "rows", boards)).toBe(builtInBoard("basketball"));
  });

  it("names: trimmed, never empty or too long, and suggested without repeats", () => {
    expect(cleanBoardName("  Big   game ")).toBe("Big game");
    expect(cleanBoardName("   ")).toBeNull();
    expect(cleanBoardName("x".repeat(61))).toBeNull();
    expect(cleanBoardName(7)).toBeNull();
    expect(suggestedName("basketball", [])).toBe("Basketball board");
    expect(suggestedName("basketball", ["basketball board"])).toBe("Basketball board 2");
  });
});

describe("TemplateBoard", () => {
  const html = (template: BoardTemplate, paper = false) =>
    renderToStaticMarkup(createElement(TemplateBoard, { away: PRACTICE_BOARD.away, home: PRACTICE_BOARD.home, template, paper }));

  it("draws every player of both teams once, as a tile the board writer can open", () => {
    const out = html(LOOK);
    for (const team of [PRACTICE_BOARD.away, PRACTICE_BOARD.home]) {
      for (const p of team.players) expect(out.split(`data-player="${p.id}"`).length - 1, p.id).toBeGreaterThanOrEqual(1);
    }
  });

  it("uses each team's own color, whatever the template", () => {
    const out = html(LOOK);
    expect(out).toContain(PRACTICE_BOARD.away.color);
    expect(out).toContain(PRACTICE_BOARD.home.color);
  });

  it("shows the template's stat labels", () => {
    const out = html(LOOK);
    for (const label of LOOK.stats) expect(out).toContain(`>${label}<`);
  });
});
