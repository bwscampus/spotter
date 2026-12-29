import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { chatBody, createOpenRouterClient, PROVIDER_POLICY } from "@/lib/ai/openrouter";
import { cleanReadFiles, planFirstTeam } from "@/lib/firstTeam";
import { planTeamUpdate, type SavedPlayer } from "@/lib/teamUpdate";
import { cleanExtraRows, cleanTeamCards, EXTRAS_SCHEMA } from "@/lib/upload/extras";
import { readUpload } from "@/lib/upload/read";

// What a finished board says beyond its roster and stats (Jed, Dec 28): a
// second read beside the main one, saved with the team and its players, and
// never at the main read's cost. Every name is made up.

const fixture = (name: string) => new Uint8Array(readFileSync(join(process.cwd(), "test/fixtures/uploads", name)));
type Sent = ReturnType<typeof chatBody>;

const MAIN = {
  kinds: ["roster"],
  team: {
    school: "Lakeview",
    mascot: "Lakers",
    level: "varsity",
    sport: "Football",
    sport_code: "football",
    season: "2026-27",
    color: "",
    coach: "",
    storylines: [],
  },
  players: [
    { number: "7", first: "Owen", last: "Harrow", position: "QB", grade: "Sr.", height: "", weight: "", pronunciation: "", high_school: "", unsure: false },
    { number: "7", first: "Wesley", last: "Harrow", position: "DB", grade: "So.", height: "", weight: "", pronunciation: "", high_school: "", unsure: false },
  ],
  stats: [],
  schedule: [],
};
const EXTRAS = {
  players: [
    {
      number: "7",
      first: "Wesley",
      last: "Harrow",
      hometown: "Fresno, Calif.",
      bats: "",
      throws: "",
      from: "",
      tag: "Freshman",
      notes: ["[[yellow:Last game]] 9 tackles"],
      lines: [{ label: "Last year", text: "41 tkl" }],
    },
    { number: "", first: "", last: "", hometown: "Nowhere", bats: "", throws: "", from: "", tag: "", notes: [], lines: [] },
  ],
  cards: [
    { kind: "coach", title: "Head coach", side: "both", lines: ["6th year, 44-21"], cols: [], rows: [] },
    { kind: "stats", title: "Offense", side: "offense", lines: [], cols: [], rows: [["Total yards", "412"]] },
    { kind: "next", title: "Next game", side: "both", lines: ["at Corliss"], cols: [], rows: [] },
  ],
};

function fake(extras: (sent: Sent) => unknown) {
  const calls: Sent[] = [];
  const fetcher = async (_url: string | URL | Request, init?: RequestInit) => {
    const sent = JSON.parse(String(init?.body)) as Sent;
    calls.push(sent);
    const reply = sent.response_format.json_schema.name === "upload_extras" ? extras(sent) : MAIN;
    if (typeof reply === "number") return new Response("{}", { status: reply });
    return Response.json({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(reply) } }], usage: { cost: 0.01 } });
  };
  return { client: createOpenRouterClient("test-key", fetcher as unknown as typeof fetch), calls };
}
const TEAM = { name: "Lakeview", mascot: "Lakers", sport: "football" as const, season: "2026-27" };
const read = async (extras: (sent: Sent) => unknown = () => EXTRAS) => {
  const { client, calls } = fake(extras);
  const { result, totals } = await readUpload([{ bytes: fixture("hs-football-roster.png") }], { client });
  // As the browser sends it back: JSON, checked again.
  return { files: cleanReadFiles(JSON.parse(JSON.stringify(result.files))), calls, totals };
};

describe("reading them", () => {
  it("is a second read of the same file, with the same privacy settings, and both are paid for", async () => {
    const { calls, totals } = await read();
    expect(calls.map((call) => call.response_format.json_schema.name).sort()).toEqual(["upload_extras", "upload_read"]);
    for (const call of calls) expect(call.provider).toEqual(PROVIDER_POLICY);
    expect(totals.costUsd).toBeCloseTo(0.02);
  });

  it("has nothing nullable in its schema", () => {
    expect(JSON.stringify(EXTRAS_SCHEMA)).not.toMatch(/"anyOf"|"type":\[/);
  });

  it("survives the trip through the browser, without the boxes that go stale or a row about no one", async () => {
    const { files } = await read();
    const [{ answer }] = files;
    expect(answer.extras).toEqual([
      {
        number: "7",
        first: "Wesley",
        last: "Harrow",
        hometown: "Fresno, Calif.",
        bats: null,
        throws: null,
        extra: { tag: "Freshman", notes: ["[[yellow:Last game]] 9 tackles"], lines: [{ label: "Last year", text: "41 tkl" }], from: null },
      },
    ]);
    expect(answer.cards.map((card) => card.kind)).toEqual(["coach", "stats"]);
    expect(answer.cards[1]).toMatchObject({ side: "offense", table: { cols: [], rows: [["Total yards", "412"]] } });
  });

  it("a failure leaves the roster read, and says the notes were missed", async () => {
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    const { files } = await read(() => 503);
    const planned = planFirstTeam(TEAM, files);
    if (!planned.ok) throw new Error(planned.code);
    expect(planned.plan.players).toHaveLength(2);
    expect(planned.plan.board.notes).toContain("The notes in one file couldn't be read. If there were any, upload it again to add them.");
  });

  it("drops what isn't one, and cuts what's too long for its column", () => {
    expect(cleanExtraRows("x")).toEqual([]);
    expect(cleanTeamCards({})).toEqual([]);
    const [row] = cleanExtraRows([{ last: "Harrow", hometown: "x".repeat(500), bats: "L".repeat(50) }]);
    expect(row.hometown).toHaveLength(80);
    expect(row.bats).toHaveLength(12);
  });
});

describe("saving them", () => {
  it("a new team: on the right brother, with the team's boxes", async () => {
    const planned = planFirstTeam(TEAM, (await read()).files);
    if (!planned.ok) throw new Error(planned.code);
    expect(planned.plan.players.map((p) => [p.first_name, p.hometown, p.extra?.tag ?? null])).toEqual([
      ["Owen", null, null],
      ["Wesley", "Fresno, Calif.", "Freshman"],
    ]);
    expect(planned.plan.cards).toHaveLength(2);
  });

  const saved: SavedPlayer = {
    jersey: "7",
    first_name: "Wesley",
    last_name: "Harrow",
    position: "DB",
    grade: "So.",
    height: null,
    weight: null,
    pronunciations: [],
    spoken_forms: [],
    spot_mode: "normal",
    season_stats: null,
    season_lines: [],
    stats_as_of: null,
    heard_as: [],
    facts: [],
    starter: false,
    career_lines: [],
    game_lines: [],
    hometown: "Clovis, Calif.",
    bats: "L",
    throws: null,
    extra: { tag: null, notes: ["Old note"], lines: [], from: null },
  };
  const team = { school: "Lakeview", sport: "football", color: null };

  it("a team that's there: what the file has replaces, what it doesn't have stays", async () => {
    const planned = planTeamUpdate(team, [saved], (await read()).files, "replace");
    if (!planned.ok) throw new Error(planned.code);
    expect(planned.plan.players!.find((p) => p.first_name === "Wesley")).toMatchObject({ hometown: "Fresno, Calif.", bats: "L", extra: { tag: "Freshman" } });
    const plain = planTeamUpdate(team, [saved], (await read(() => ({ players: [], cards: [] }))).files, "replace");
    if (!plain.ok) throw new Error(plain.code);
    expect(plain.plan.players!.find((p) => p.first_name === "Wesley")).toMatchObject({ hometown: "Clovis, Calif.", extra: { notes: ["Old note"] } });
    expect(plain.plan.cards).toBeNull();
  });

  it("a later stats sheet never wipes the board's notes or the coach's box", async () => {
    const coach = { kind: "coach" as const, title: "Head coach", side: null, lines: ["6th year"], table: null };
    const had = { tag: "Captain", notes: ["Old note"], lines: [{ label: "Last year", text: "30 tkl" }], from: "Marlow" };
    const sheet = {
      players: [{ ...EXTRAS.players[0], hometown: "", tag: "", notes: [], lines: [{ label: "Career", text: "88 tkl" }] }],
      cards: [EXTRAS.cards[1]],
    };
    const planned = planTeamUpdate({ ...team, cards: [coach] }, [{ ...saved, extra: had }], (await read(() => sheet)).files, "replace");
    if (!planned.ok) throw new Error(planned.code);
    const wesley = planned.plan.players!.find((p) => p.first_name === "Wesley")!;
    expect(wesley.extra).toEqual({ ...had, lines: [{ label: "Career", text: "88 tkl" }] });
    expect(planned.plan.cards!.map((card) => card.kind)).toEqual(["stats", "coach"]);
  });
});
