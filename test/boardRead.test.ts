import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { chatBody, createOpenRouterClient, PROVIDER_POLICY } from "@/lib/ai/openrouter";
import { cleanEdit, EDIT_SCHEMA, EDIT_SYSTEM_PROMPT, editBoard } from "@/lib/upload/boardEdit";
import { BOARD_SCHEMA, BOARD_SYSTEM_PROMPT, readBoard } from "@/lib/upload/boardRead";
import { cleanFacts, compose, type BoardFacts } from "@/lib/yourBoard/compose";
import { blocksOf, MAX_LAYOUT_BYTES, type Area } from "@/lib/yourBoard/layout";
import { ALL_PRESETS, PRESETS } from "@/lib/yourBoard/presets";

// Reading an old board into its layout, and reading it again with what the
// announcer asked to change (Jed, Dec 28), with a fake OpenRouter; then the
// endpoint's guards, with the account and spend gates faked.

const fixture = (name: string) => new Uint8Array(readFileSync(join(process.cwd(), "test/fixtures/uploads", name)));
type Sent = ReturnType<typeof chatBody>;
type Part = { type: string; text?: string };

function fake(answer: ((sent: Sent) => unknown) | number) {
  const calls: Sent[] = [];
  const fetcher = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
    const sent = JSON.parse(String(init?.body)) as Sent;
    calls.push(sent);
    if (typeof answer === "number") return new Response("{}", { status: answer });
    return Response.json({
      choices: [{ finish_reason: "stop", message: { content: JSON.stringify(answer(sent)) } }],
      usage: { prompt_tokens: 1000, completion_tokens: 200, cost: 0.02 },
    });
  });
  return { client: createOpenRouterClient("test-key", fetcher as unknown as typeof fetch), calls, fetcher };
}
const textsOf = (sent: Sent) => (sent.messages[1].content as Part[]).flatMap((part) => (part.type === "text" ? [part.text!] : []));
const change = { box: null, about: null, text: "Swap the teams" };
const SWAP = { steps: [{ change: 1, do: "teams", how: "swap" }], not_done: [] };
const BOARD = compose(PRESETS.basketball[0].facts)!;

const ANSWER = {
  is_board: true,
  sport: "basketball",
  teams: "beside",
  shared: [],
  bar: ["record"],
  parts: [
    {
      has: "players",
      unit: "same",
      row: 0,
      col: 0,
      width: 1,
      title: "Starters",
      who: ["START"],
      shown: 5,
      across: 2,
      down: false,
      by_number: true,
      spots: [],
      shape: "same",
      form: "same",
      at: "same",
      bar: "same",
      stats: [],
    },
    {
      has: "storylines",
      unit: "same",
      row: 1,
      col: 0,
      width: 1,
      title: "Notes",
      who: [],
      shown: 1,
      across: 1,
      down: false,
      by_number: false,
      spots: [],
      shape: "same",
      form: "same",
      at: "same",
      bar: "same",
      stats: [],
    },
  ],
  player: {
    shape: "box",
    stats: ["PPG", "RPG"],
    form: "strip",
    at: "under",
    second: "none",
    bio: ["position"],
    bar: false,
    slim: false,
    notes: 2,
    last: false,
    blanks: ["FOULS"],
  },
  look: {
    number: "box",
    name: "plain",
    caps: true,
    tinted: false,
    first: "above",
    lines: "heavy",
    corners: "square",
    shade: false,
    joined: false,
    mark: "yellow",
    season_ink: "ink-blue",
    second_ink: "none",
    last_ink: "none",
  },
};

describe("the board's schema and prompt", () => {
  it("is strict and has nothing nullable (Anthropic takes at most 16)", () => {
    const walk = (node: unknown): void => {
      if (typeof node !== "object" || node === null) return;
      const object = node as Record<string, unknown>;
      expect(Array.isArray(object.type)).toBe(false);
      expect(object).not.toHaveProperty("anyOf");
      if (object.type === "object") {
        expect(object.additionalProperties).toBe(false);
        expect(object.required).toEqual(Object.keys(object.properties as object));
      }
      Object.values(object).forEach(walk);
    };
    walk(BOARD_SCHEMA);
    walk(EDIT_SCHEMA);
  });

  it("asks for no names, numbers or team colors", () => {
    expect(BOARD_SYSTEM_PROMPT).toContain("Never copy a player's, coach's or school's name");
    expect(BOARD_SYSTEM_PROMPT).toContain("Never describe a team's colors");
  });
});

describe("reading a board", () => {
  it("answers what it looks like, which makes a layout, with the privacy settings of every call", async () => {
    const { client, calls } = fake(() => ANSWER);
    const { result, totals } = await readBoard({ bytes: fixture("hs-football-roster.png") }, { client });
    if (!result.ok) throw new Error(result.code);
    expect(calls[0].provider).toEqual(PROVIDER_POLICY);
    expect(totals.costUsd).toBeCloseTo(0.02);
    expect(result.facts.parts[0]).toMatchObject({ title: "Starters", byNumber: true, shape: null, unit: null, bar: null });
    expect(result.facts.look).toMatchObject({ mark: "yellow", inks: { season: "ink-blue", second: null, last: null } });
    const layout = compose(result.facts)!;
    const players = blocksOf(layout.page).find((block) => block.is === "players");
    expect(players).toMatchObject({ across: 2, order: "number", face: { stats: ["PPG", "RPG"], second: null, blanks: ["FOULS"] } });
  });

  it("says when the file isn't a board, or the answer has no players in it", async () => {
    const png = () => fixture("hs-football-roster.png");
    expect(
      (
        await readBoard(
          { bytes: png() },
          fake(() => ({ ...ANSWER, is_board: false })),
        )
      ).result,
    ).toEqual({ ok: false, code: "not_a_board" });
    expect(
      (
        await readBoard(
          { bytes: png() },
          fake(() => ({ ...ANSWER, parts: [] })),
        )
      ).result,
    ).toEqual({ ok: false, code: "bad_answer" });
    expect((await readBoard({ bytes: png() }, fake(503))).result).toEqual({ ok: false, code: "ai_failed" });
  });

  it("takes only pictures and PDFs, and never calls the model for anything else", async () => {
    const { client, fetcher } = fake(() => ANSWER);
    expect((await readBoard({ bytes: fixture("hs-football-roster.csv") }, { client })).result).toEqual({ ok: false, code: "unsupported_type" });
    expect((await readBoard({ bytes: new Uint8Array(0) }, { client })).result).toEqual({ ok: false, code: "empty_file" });
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe("a change", () => {
  it("sends the board as numbered boxes with the file and the changes, never a name, and the same privacy settings", async () => {
    const { client, calls } = fake(() => SWAP);
    const changes = [change, { box: 3, about: "A player's box (G)", text: "Assists first" }];
    const { result, totals } = await editBoard({ layout: BOARD, changes, bytes: fixture("hs-football-roster.png") }, { client });
    expect(calls[0].provider).toEqual(PROVIDER_POLICY);
    expect(totals.costUsd).toBeCloseTo(0.02);
    expect((calls[0].messages[1].content as Part[]).some((part) => part.type === "image_url")).toBe(true);
    expect(textsOf(calls[0]).at(-1)).toContain("- BOX 3 (size");
    expect(textsOf(calls[0]).at(-1)).toContain("2. On box 3 (A player's box (G)): Assists first");
    // The one that got no step is said.
    expect(result).toMatchObject({ ok: true, notDone: [expect.stringContaining("Assists first")] });
  });

  it("says why nothing came back", async () => {
    const ask = (answer: Parameters<typeof fake>[0]) => editBoard({ layout: BOARD, changes: [change], bytes: null }, fake(answer));
    expect((await ask(503)).result).toEqual({ ok: false, code: "ai_failed" });
    expect((await ask(() => "nonsense")).result).toMatchObject({ ok: true, layout: BOARD, notDone: [expect.any(String)] });
    expect(
      (
        await editBoard(
          { layout: BOARD, changes: [change], bytes: fixture("hs-football-roster.csv") },
          fake(() => SWAP),
        )
      ).result,
    ).toEqual({
      ok: false,
      code: "unsupported_type",
    });
  });

  it("tells it every step and setting there is", () => {
    for (const word of ["swap", "upcoming", "matchup", "across", "corners", "bottom right"]) expect(EDIT_SYSTEM_PROMPT).toContain(word);
  });

  it("takes only a clean board with at least one change, cut to size", () => {
    expect(cleanEdit(null)).toBeNull();
    expect(cleanEdit({ layout: BOARD, changes: [] })).toBeNull();
    expect(cleanEdit({ layout: BOARD, changes: [{ about: null, text: "  " }] })).toBeNull();
    expect(cleanEdit({ layout: { v: 2, sport: "cricket" }, changes: [change] })).toBeNull();
    const kept = cleanEdit({ layout: BOARD, changes: Array.from({ length: 40 }, () => ({ box: 999, about: "a\nb", text: "x".repeat(900) })) })!;
    expect(kept.changes).toHaveLength(20);
    expect(kept.changes[0]).toEqual({ box: null, about: "a b", text: "x".repeat(300) });
  });
});

describe("the designs", () => {
  it("gives the storylines more of the page when asked", () => {
    const share = (facts: BoardFacts) => {
      let found = 0;
      const walk = (area: Area) => {
        if ("cols" in area) {
          const all = area.cols.reduce((n, part) => n + part.size, 0);
          for (const part of area.cols)
            if (blocksOf(part).some((b) => b.is === "stories") && !blocksOf(part).some((b) => b.is === "players")) found ||= part.size / all;
        }
        if (!("block" in area)) ("rows" in area ? area.rows : area.cols).forEach(walk);
      };
      walk(compose(facts)!.page);
      return found;
    };
    const facts = cleanFacts(PRESETS.football[0].facts)!;
    expect(share({ ...facts, storySize: "bigger" })).toBeGreaterThan(share(facts));
    expect(share({ ...facts, storySize: "biggest" })).toBeGreaterThan(share({ ...facts, storySize: "bigger" }));
  });

  it("every design fits what a saved board holds, with room left", () => {
    for (const { id, facts } of ALL_PRESETS) expect(JSON.stringify(compose(facts)).length, id).toBeLessThan(MAX_LAYOUT_BYTES * 0.75);
  });
});

const gate = vi.hoisted(() => ({ result: { ok: true, user: { id: "u1" } } as unknown }));
const usage = vi.hoisted(() => ({ begin: vi.fn(), finish: vi.fn() }));
vi.mock("@/lib/server/auth", () => ({ requireVerifiedUser: async () => gate.result }));
vi.mock("@/lib/server/usage", () => ({ beginUsage: usage.begin, finishUsage: usage.finish }));

describe("POST /api/my-board/read", () => {
  const post = async (fields: [string, string | Blob][], site = "same-origin") => {
    const { POST } = await import("@/app/api/my-board/read/route");
    const form = new FormData();
    for (const [name, value] of fields) form.append(name, value);
    return POST(new Request("http://localhost/api/my-board/read", { method: "POST", body: form, headers: { "sec-fetch-site": site } }));
  };
  const png = () => new Blob([fixture("hs-football-roster.png")]);
  const redo = JSON.stringify({ layout: BOARD, changes: [change] });

  beforeEach(() => {
    gate.result = { ok: true, user: { id: "u1" } };
    usage.begin.mockReset().mockResolvedValue({ ok: true, ticket: { id: "t" } });
    usage.finish.mockReset().mockResolvedValue(undefined);
    vi.stubEnv("OPENROUTER_API_KEY", "test-key");
    vi.stubGlobal("fetch", async () =>
      Response.json({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(ANSWER) } }], usage: { cost: 0.02 } }),
    );
    vi.spyOn(console, "info").mockImplementation(() => undefined);
  });

  it("reads a file, or makes changes with or without one, and records each one's cost", async () => {
    for (const fields of [
      [["file", png()]],
      [
        ["file", png()],
        ["text", redo],
      ],
      [["text", redo]],
    ] as [string, string | Blob][][]) {
      const response = await post(fields);
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body).toMatchObject(fields.some(([name]) => name === "text") ? { layout: { v: 2, sport: "basketball" } } : { facts: { sport: "basketball" } });
      expect(usage.finish).toHaveBeenLastCalledWith("u1", { id: "t" }, expect.objectContaining({ ok: true, costUsd: 0.02 }));
    }
    expect(usage.finish).toHaveBeenCalledTimes(3);
  });

  it("says how to get a Word or Excel board in, and where a roster goes instead", async () => {
    for (const name of ["hs-basketball-roster.doc", "hs-football-roster.xlsx", "hs-football-roster.csv"]) {
      const response = await post([["file", new Blob([fixture(name)])]]);
      expect(response.status, name).toBe(422);
      expect((await response.json()).error, name).toMatch(/save it as a PDF|photo of it/i);
    }
    vi.stubGlobal("fetch", async () =>
      Response.json({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ ...ANSWER, is_board: false }) } }], usage: { cost: 0.02 } }),
    );
    expect((await (await post([["file", png()]])).json()).error).toMatch(/roster or stats.*Teams/);
  });

  it("refuses another site, a signed-out visitor, nothing to read, two files and a broken redo, before spending anything", async () => {
    expect((await post([["file", png()]], "cross-site")).status).toBe(403);
    expect((await post([])).status).toBe(400);
    expect(
      (
        await post([
          ["file", png()],
          ["file", png()],
        ])
      ).status,
    ).toBe(400);
    expect(
      (
        await post([
          ["file", png()],
          ["text", "{"],
        ])
      ).status,
    ).toBe(400);
    gate.result = { ok: false, response: Response.json({}, { status: 401 }) };
    expect((await post([["file", png()]])).status).toBe(401);
    expect(usage.begin).not.toHaveBeenCalled();
  });
});
