import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { cleanReadFiles, planFirstTeam } from "@/lib/firstTeam";
import { planTeamUpdate } from "@/lib/teamUpdate";
import { detectType } from "@/lib/upload/detect";
import { prepare } from "@/lib/upload/prepare";
import type { FileResult } from "@/lib/upload/types";
import { whyNone } from "@/lib/uploadWhy";
import { wordText } from "@/lib/upload/word";

// Dec 29: an announcer's rosters were Word files and the only PDF with the players in it was the stats, and StatCast
// answered "We couldn't find a roster in that file" to all of it. Every name is made up.

const docx = (body: string) =>
  new Uint8Array(zipSync({ "[Content_Types].xml": strToU8("<Types/>"), "word/document.xml": strToU8(`<w:document><w:body>${body}</w:body></w:document>`) }));
const p = (inner: string) => `<w:p w:rsidR="00"><w:pPr><w:tabs><w:tab w:val="left"/></w:tabs></w:pPr>${inner}</w:p>`;
const t = (text: string) => `<w:r><w:t xml:space="preserve">${text}</w:t></w:r>`;
const row = (...cells: string[]) => `<w:tr>${cells.map((cell) => `<w:tc><w:tcPr/>${p(t(cell))}</w:tc>`).join("")}</w:tr>`;

describe("a Word file", () => {
  it("is known from its bytes and goes to the reader as text", async () => {
    const file = docx(p(t("0 Jaylen Pruitt")));
    expect(detectType(file)).toBe("docx");
    expect(await prepare(file, "docx")).toEqual([{ type: "text", text: "0 Jaylen Pruitt" }]);
  });

  it("a table is a line a row, tabs and paragraphs hold their places, and accents and symbols survive", () => {
    const text = wordText(
      docx(
        p(t("Women&#x2019;s Basketball &amp; Roster")) +
          `<w:tbl>${row("0", "Jaylen Pruitt", "G")}${row("5", "Zoë Marchetti", "")}</w:tbl>` +
          p(`${t("#11")}<w:r><w:tab/></w:r>${t("Carter ")}${t("(KAR-ter)")}`),
      ),
    );
    expect(text).toBe("Women\u2019s Basketball & Roster\n0 | Jaylen Pruitt | G\n5 | Zoë Marchetti\n#11 | Carter (KAR-ter)");
  });

  it("reads a text box once, and never what was deleted", () => {
    const box = (text: string) => `<w:txbxContent>${p(t(text))}</w:txbxContent>`;
    const both = `<mc:AlternateContent><mc:Choice>${box("Captains: Pruitt")}</mc:Choice><mc:Fallback>${box("Captains: Pruitt")}</mc:Fallback></mc:AlternateContent>`;
    expect(wordText(docx(p(`<w:r>${both}</w:r>`) + p(`<w:del><w:r><w:delText>Old Name</w:delText></w:r></w:del>${t("New Name")}`)))).toBe(
      "Captains: Pruitt\nNew Name",
    );
  });

  it("a damaged one is unreadable, not a crash", async () => {
    await expect(prepare(docx("").slice(0, 60), "docx")).rejects.toMatchObject({ code: "unreadable_file" });
  });
});

const NAMES = ["Pruitt, Jaylen", "Przybylski, Kacper", "Carter, Isaiah", "Nwachukwu, Obinna", "Thao, Vang", "Blankenship, Xavier"];
const team = {
  school: "Ashford Glen",
  mascot: null,
  level: null,
  sport: "Basketball",
  sportCode: "basketball",
  season: "2026-27",
  color: null,
  coach: null,
  storylines: [],
};
const stats = (names = NAMES, scope = "season"): FileResult => ({
  index: 0,
  ok: true,
  source: "pdf",
  kinds: ["stats"],
  looksLike: null,
  team: team as never,
  otherTeams: [],
  players: [],
  stats: [
    {
      name: null,
      scope: scope as never,
      columns: ["GP", "PTS", "AVG"],
      rows: [...names, "Total,", "Opponents,"].map((name, i) => {
        const [last, first] = name.split(",").map((part) => part.trim());
        return {
          number: i < names.length ? ["05", "00", "0", "11", "20", "33"][i] : null,
          first: first || null,
          last,
          date: null,
          opponent: null,
          values: ["9", String(90 - i), "10.0"],
        };
      }),
    },
  ],
  schedule: [],
  extras: [],
  cards: [],
  missedNotes: false,
});
const choice = { name: "Ashford Glen", mascot: "Falcons", sport: "basketball" as const, season: "2026-27" };

describe("stats with no roster", () => {
  it("start a team: each player once with their numbers, and not the totals", () => {
    const planned = planFirstTeam(choice, cleanReadFiles([stats()]));
    if (!planned.ok) throw new Error(planned.code);
    expect(planned.plan.players.map((one) => [one.jersey, one.first_name, one.last_name])).toEqual([
      ["00", "Kacper", "Przybylski"],
      ["0", "Isaiah", "Carter"],
      ["5", "Jaylen", "Pruitt"],
      ["11", "Obinna", "Nwachukwu"],
      ["20", "Vang", "Thao"],
      ["33", "Xavier", "Blankenship"],
    ]);
    expect(planned.plan.players[2].season_lines).toEqual(["GP 9, PTS 90, AVG 10.0"]);
    // It prints a 0 as well, so its 00 is a real 00 and isn't asked about (test/readTeams.test.ts).
    expect(planned.plan.board.notes[0]).toContain("The players came from the stats");
    expect(planned.plan.board.notes.join()).not.toContain("Check number 00");
  });

  it("start a saved team that has no players, and never touch one that has a roster of its own in the upload", () => {
    const saved = planTeamUpdate({ school: "Ashford Glen", sport: "basketball", color: null }, [], cleanReadFiles([stats()]), "add");
    expect(saved.ok && saved.plan.players?.length).toBe(6);
    const roster = {
      ...stats(),
      index: 1,
      kinds: ["roster"],
      stats: [],
      players: [
        {
          number: "5",
          first: "Jaylen",
          last: "Pruitt",
          position: "G",
          grade: "Sr",
          height: null,
          weight: null,
          pronunciation: null,
          highSchool: null,
          unsure: false,
        },
      ],
    } as FileResult;
    const both = planFirstTeam(choice, cleanReadFiles([stats(), roster]));
    expect(both.ok && both.plan.players.map((one) => [one.last_name, one.position])).toEqual([["Pruitt", "G"]]);
  });

  it("aren't a team when they're one player's page or career records", () => {
    for (const file of [stats(NAMES.slice(0, 1)), stats(NAMES, "career")])
      expect(planFirstTeam(choice, cleanReadFiles([file]))).toEqual({ ok: false, code: "no_roster" });
  });

  it("a schedule on its own says what it is", () => {
    const schedule = {
      ...stats(),
      kinds: ["schedule"],
      stats: [],
      schedule: [{ date: "2026-12-30", opponent: "Kettle Creek", score: null, site: "home", league: false }],
    } as FileResult;
    expect(whyNone([schedule], ["schedule.pdf"], "roster")).toContain("This looks like a schedule");
  });
});
