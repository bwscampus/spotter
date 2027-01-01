import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { OpenRouterClient } from "@/lib/ai/openrouter";
import { readBoard } from "@/lib/upload/boardRead";
import { readUpload } from "@/lib/upload/read";
import type { FileResult } from "@/lib/upload/types";
import { unreadNotes, whyNone, worthAgain } from "@/lib/uploadWhy";

// Dec 30: an announcer was told "We couldn't find a roster in that file" the day before a game, whatever was wrong with
// it. Every file that can't be used now says what it is and what to do next. Every name is made up.

const fixture = (name: string) => new Uint8Array(readFileSync(new URL(`./fixtures/uploads/${name}`, import.meta.url)));
const bytes = (text: string) => new TextEncoder().encode(text);

/** An OpenRouter that turns every request down (`status`), or answers with `body`. */
function openRouter(status: number, body: unknown = { error: { message: "no" } }): OpenRouterClient {
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  return { apiKey: "test", fetch: (async () => Response.json(body, { status })) as typeof fetch } as OpenRouterClient;
}
const answers = (content: unknown) =>
  openRouter(200, { choices: [{ finish_reason: "stop", message: { content: JSON.stringify(content) } }], usage: { prompt_tokens: 1, completion_tokens: 1 } });
const nothing = {
  kinds: [],
  looks_like: "",
  team: { school: "", mascot: "", level: null, sport: "", sport_code: null, season: "", color: "", coach: "", storylines: [] },
  players: [],
  stats: [],
  schedule: [],
};

afterEach(() => vi.restoreAllMocks());

describe("a PDF the AI service turns down says why, not 'try again'", () => {
  it.each([
    ["with a password", "%PDF-1.7\n1 0 obj<<>>endobj\ntrailer<</Encrypt 5 0 R/Root 1 0 R>>", "locked_file"],
    ["that's damaged", "%PDF-1.7\n1 0 obj<</Type/Cat", "unreadable_file"],
    ["with 800 pages", `%PDF-1.7\n${"<</Type /Page /Parent 2 0 R>>\n".repeat(800)}`, "file_too_long"],
  ])("%s", async (_, text, code) => {
    const { result } = await readUpload([{ bytes: bytes(text) }], { client: openRouter(400) });
    expect(result.files[0]).toMatchObject({ ok: false, source: "pdf", code });
    const board = await readBoard({ bytes: bytes(text) }, { client: openRouter(400) });
    expect(board.result).toEqual({ ok: false, code });
  });

  it("a good PDF turned down because the service is down still says to try again", async () => {
    const { result } = await readUpload([{ bytes: fixture("hs-football-roster.pdf") }], { client: openRouter(503) });
    expect(result.files[0]).toMatchObject({ ok: false, code: expect.stringMatching(/^ai_/) });
  });
});

describe("what a file looks like", () => {
  it("comes back with a file that holds nothing for us", async () => {
    const { result } = await readUpload([{ bytes: fixture("hs-football-roster.png") }], {
      client: answers({ ...nothing, looks_like: "a photo of a sunset." }),
    });
    expect(result.files[0]).toEqual({ index: 0, ok: false, source: "png", code: "nothing_found", looksLike: "a photo of a sunset" });
  });

  it("names a kind of file that isn't taken", async () => {
    const { result } = await readUpload([{ bytes: new Uint8Array([0x42, 0x4d, 0x36, 0, 0, 0, 0, 0, 0, 0]) }], { client: openRouter(500) });
    expect(result.files[0]).toEqual({ index: 0, ok: false, source: null, code: "unsupported_type", format: "bmp" });
  });
});

const failed = (code: string, extra: object = {}) => ({ index: 0, ok: false, source: null, code, ...extra }) as FileResult;
const read = (extra: object) =>
  ({
    index: 0,
    ok: true,
    source: "pdf",
    kinds: [],
    looksLike: null,
    team: {},
    players: [],
    stats: [],
    schedule: [],
    extras: [],
    cards: [],
    ...extra,
  }) as unknown as FileResult;
const game = { date: "2026-12-01", opponent: "Quillfeather", score: null, site: "home", league: null };
const table = { name: null, scope: "season", columns: ["PTS"], rows: [{ number: "4", first: "A", last: "B", date: null, opponent: null, values: ["1"] }] };

describe("the words a person sees", () => {
  const roster = (files: FileResult[], names = files.map((_, i) => `file-${i + 1}.pdf`)) => whyNone(files, names, "roster");

  it.each([
    [failed("unsupported_type", { format: "xls" }), /old Excel file.*Save As.*\.xlsx/],
    [failed("unsupported_type", { format: "powerpoint" }), /PowerPoint.*PDF/],
    [failed("unsupported_type", { format: "opendocument" }), /OpenOffice or LibreOffice.*PDF/],
    [failed("unsupported_type", { format: "apple" }), /Pages, Numbers or Keynote.*Export.*PDF/],
    [failed("unsupported_type", { format: "zip" }), /zip.*Open it/],
    [failed("unsupported_type", { format: "bmp" }), /JPG or PNG/],
    [failed("unsupported_type", { format: "email" }), /saved email.*attached/],
    [failed("unsupported_type", { format: "link" }), /only a link.*[Dd]ownload/],
    [failed("unsupported_type", { format: "media" }), /video or sound/],
    [failed("unsupported_type"), /can't read that kind of file.*PDF, a photo, a spreadsheet or a Word file/],
    [failed("locked_file"), /password/],
    [failed("unreadable_file"), /damaged.*again/],
    [failed("empty_file"), /nothing in that file/],
    [failed("file_too_large"), /over 20 MB/],
    [failed("file_too_long"), /too long.*pages/],
    [failed("cut_off"), /too long.*pages/],
    [failed("ai_timeout"), /took too long.*[Tt]ry again/],
    [failed("ai_failed"), /isn't working right now.*Try again/],
    [failed("nothing_found", { looksLike: "a parking notice" }), /^This looks like a parking notice, not a roster\. Drop /],
    [failed("nothing_found"), /couldn't find a roster/],
    [read({ kinds: ["schedule"], schedule: [game] }), /^This looks like a schedule, so it doesn't have the players\./],
    [read({ kinds: ["stats"], stats: [table] }), /^This looks like stats.*too few players/],
    [read({ kinds: ["roster"], looksLike: "a blank roster form" }), /^This looks like a blank roster form/],
  ])("%j", (file, words) => {
    const said = roster([file]);
    expect(said).toMatch(words);
    // Always a next step, never a code, never a dash.
    expect(said).not.toMatch(/undefined|null|_|\u2014/);
    expect(said.split(". ").length).toBeGreaterThan(1);
  });

  it("two files with different troubles each get their own line, by name", () => {
    expect(roster([failed("locked_file"), failed("nothing_found", { looksLike: "a schedule" })], ["varsity.pdf", "games.pdf"]).split("\n")).toEqual([
      expect.stringMatching(/^varsity\.pdf: That file has a password/),
      expect.stringMatching(/^games\.pdf: This looks like a schedule/),
    ]);
  });

  it("two files with the same trouble get one line", () => {
    expect(roster([failed("ai_failed"), failed("ai_failed")])).not.toContain("file-1");
  });

  it("on a team's own page, anything with players, stats or games would do", () => {
    expect(whyNone([failed("nothing_found", { looksLike: "a parking notice" })], ["a.pdf"], "team")).toBe(
      "This looks like a parking notice. Drop this team's roster, stats or schedule.",
    );
  });

  it("a file left out of a good upload is named, with its reason", () => {
    expect(unreadNotes([read({ kinds: ["roster"] }), failed("locked_file")], ["roster.pdf", "stats.pdf"])).toEqual([
      expect.stringMatching(/^stats\.pdf wasn't used\. That file has a password/),
    ]);
    // Only the reader's own trouble is worth sending the same file again.
    expect([failed("ai_timeout"), failed("ai_unavailable"), failed("locked_file"), failed("empty_file")].map((file) => worthAgain([file]))).toEqual([
      true,
      true,
      false,
      false,
    ]);
    // The roster is in already, so it doesn't ask for one.
    const photo = { ...failed("nothing_found"), looksLike: "a photo of a sunset" } as FileResult;
    expect(unreadNotes([read({ kinds: ["roster"] }), photo], ["roster.pdf", "sky.jpg"])).toEqual(["sky.jpg wasn't used. This looks like a photo of a sunset."]);
  });
});
