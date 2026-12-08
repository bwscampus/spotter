import { describe, expect, it } from "vitest";
import type { LogRow } from "@/lib/matching/matchLog";
import { csvCell, csvFileName, heardCsv, playersCsv, toCsv } from "@/lib/recap/csv";
import type { Counted } from "@/lib/recap/summary";

// The game log spreadsheets (Jed, Dec 6: CSV): escaped so a cell can never run
// as a formula, and quoted where a comma, quote or line break would split it.

describe("csvCell", () => {
  it.each([
    ['=HYPERLINK("x")', '"\'=HYPERLINK(""x"")"'],
    ["+1", "'+1"],
    ["-2+3", "'-2+3"],
    ["@SUM(A1)", "'@SUM(A1)"],
    ["\tcmd", "'\tcmd"],
  ])("puts a ' before a formula: %j", (value, out) => {
    expect(csvCell(value)).toBe(out);
  });

  it("quotes commas, quotes and line breaks, and leaves plain text and numbers alone", () => {
    expect(csvCell("O'Garro")).toBe("O'Garro");
    expect(csvCell("Smith, Jr.")).toBe('"Smith, Jr."');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("two\nlines")).toBe('"two\nlines"');
    expect(csvCell(-3)).toBe("-3");
    expect(csvCell(12)).toBe("12");
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
  });

  it("writes a whole file with a byte-order mark and Windows line ends", () => {
    expect(toCsv(["a", "b"], [[1, "x"]])).toBe("\uFEFFa,b\r\n1,x\r\n");
  });
});

describe("the players file", () => {
  const row = (last: string, said: number): Counted => ({
    player: { id: last, teamId: "t", team: "Falcons", jersey: "4", first: "Sam", last, pronunciation: null },
    said,
    opened: said,
    tapped: 1,
    heldBack: 0,
    closedFast: 0,
  });

  it("has one row per player, with the counts End game saved", () => {
    expect(playersCsv([row("Pruitt", 12), row("=cmd", 0)]).split("\r\n")).toEqual([
      "\uFEFFteam,number,first_name,last_name,times_said,opened_by_voice,opened_by_tap",
      "Falcons,4,Sam,Pruitt,12,12,1",
      "Falcons,4,Sam,'=cmd,0,0,1",
      "",
    ]);
  });
});

describe("what the mic heard", () => {
  const log: LogRow = {
    at: "2026-12-11T19:04:00.000Z",
    type: "match",
    name: "#4 Pruitt",
    word: "-pruitt",
    score: 0.98,
    threshold: 0.8,
    confidence: 0.91,
    source: "final",
    latencyMs: 12,
    domMs: 3,
    gameId: "g",
  };

  it("is the browser's log, line by line, escaped the same way", () => {
    const [header, line] = heardCsv([log]).split("\r\n");
    expect(header).toBe("\uFEFFtimestamp,type,name,word,match_score,threshold,deepgram_confidence,result,cue,cue_word,reason,ms_to_paint,ms_to_dom");
    expect(line).toBe("2026-12-11T19:04:00.000Z,match,#4 Pruitt,'-pruitt,0.98,0.8,0.91,final,,,,12,3");
  });

  it("is named for the game's day", () => {
    expect(csvFileName("2026-12-11", "players")).toBe("statcast-2026-12-11-players.csv");
    expect(csvFileName("2026-12-11", "heard")).toBe("statcast-2026-12-11-what-the-mic-heard.csv");
    expect(csvFileName(null, "players")).toBe("statcast-players.csv");
    expect(csvFileName('x"; evil', "players")).toBe("statcast-players.csv");
  });
});
