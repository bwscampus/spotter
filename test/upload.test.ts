import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { chatBody, createOpenRouterClient, PROVIDER_POLICY, UPLOAD_MODEL } from "@/lib/ai/openrouter";
import { decodeText, detectType } from "@/lib/upload/detect";
import { colorOf, highSchoolFact, normalizeAnswer, seasonOf, withoutMascot, type FileAnswer } from "@/lib/upload/normalize";
import { cleanTeamName, currentSeason } from "@/lib/firstBoard";
import { MAX_FILE_TEXT_CHARS, prepare, spreadsheetText } from "@/lib/upload/prepare";
import { findProblems, sameSchool, sameSport } from "@/lib/upload/problems";
import { readUpload } from "@/lib/upload/read";
import { UPLOAD_SCHEMA } from "@/lib/upload/schema";
import { MAX_FILE_BYTES } from "@/lib/upload/types";

// The upload engine (Phase 3) with a fake OpenRouter: what's sent, how each
// file type is read, the checks, and that nothing touches the disk or the log.
// The fixtures are made up (scripts/make-upload-fixtures.mjs).

const fixture = (name: string) => new Uint8Array(readFileSync(new URL(`./fixtures/uploads/${name}`, import.meta.url)));

type Sent = ReturnType<typeof chatBody>;

/** A fetch that answers every call with `answer(body)` as the model's JSON (or an HTTP status). */
function fakeOpenRouter(answer: (body: Sent) => unknown) {
  const calls: Sent[] = [];
  const fetcher = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as Sent;
    calls.push(body);
    const reply = answer(body);
    if (typeof reply === "number") return new Response("{}", { status: reply });
    return Response.json({
      choices: [{ finish_reason: "stop", message: { content: JSON.stringify(reply) } }],
      usage: { prompt_tokens: 1000, completion_tokens: 200, cost: 0.01 },
    });
  });
  return { client: createOpenRouterClient("test-key", fetcher as unknown as typeof fetch), calls, fetcher };
}

const empty = {
  kinds: [],
  team: { school: null, mascot: null, level: null, sport: null, sport_code: null, season: null },
  players: [],
  stats: [],
  schedule: [],
};
const person = (number: string | null, first: string, last: string, extra: Record<string, unknown> = {}) => ({
  number,
  first,
  last,
  position: null,
  grade: null,
  height: null,
  weight: null,
  pronunciation: null,
  unsure: false,
  ...extra,
});
const roster = (players: unknown[], school = "Lakeview", level: string | null = "varsity") => ({
  ...empty,
  kinds: ["roster"],
  team: { school, level, sport: "Football" },
  players,
});
const stats = (rows: unknown[], school = "Lakeview") => ({
  ...empty,
  kinds: ["stats"],
  team: { school, level: null, sport: "Football" },
  stats: [{ name: "Rushing", columns: ["ATT", "YDS"], rows }],
});
const statRow = (number: string | null, first: string | null, last: string | null) => ({ number, first, last, values: ["10", null] });

const answer = (raw: unknown): FileAnswer => normalizeAnswer(raw)!;

afterEach(() => vi.restoreAllMocks());

describe("what goes to OpenRouter (TECH_RULES 5)", () => {
  it("every request keeps nothing, trains on nothing, and has no temperature", async () => {
    const { client, calls } = fakeOpenRouter(() => roster([person("1", "A", "B")]));
    await readUpload([{ bytes: fixture("hs-football-roster.csv") }, { bytes: fixture("hs-football-roster.pdf") }], { client });
    // Each file's roster and its notes (lib/upload/extras.ts).
    expect(calls).toHaveLength(4);
    for (const body of calls) {
      expect(body.provider).toEqual({ zdr: true, data_collection: "deny", require_parameters: true });
      expect(body).not.toHaveProperty("temperature");
      expect(body.model).toBe(UPLOAD_MODEL);
      expect(body.response_format.json_schema.strict).toBe(true);
    }
    expect(PROVIDER_POLICY).toEqual({ zdr: true, data_collection: "deny", require_parameters: true });
  });

  it("sends a PDF as the document itself (native), never its name", async () => {
    const { client, calls } = fakeOpenRouter(() => roster([person("1", "A", "B")]));
    await readUpload([{ bytes: fixture("hs-football-roster.pdf") }], { client });
    const parts = calls[0].messages[1].content as Array<{ type: string; file?: { filename: string; file_data: string } }>;
    const file = parts.find((part) => part.type === "file")!;
    expect(file.file!.filename).toBe("upload.pdf");
    expect(file.file!.file_data.startsWith("data:application/pdf;base64,JVBERi0")).toBe(true);
    expect(calls[0]).toMatchObject({ plugins: [{ id: "file-parser", pdf: { engine: "native" } }] });
  });

  it("sends every picture as a JPEG image, and text as text with no plugin", async () => {
    const { client, calls } = fakeOpenRouter(() => roster([person("1", "A", "B")]));
    await readUpload(
      ["png", "webp", "heic"].map((ext) => ({ bytes: fixture(`hs-football-roster.${ext}`) })),
      { client },
    );
    for (const body of calls) {
      const parts = body.messages[1].content as Array<{ type: string; image_url?: { url: string } }>;
      expect(parts.find((part) => part.type === "image_url")!.image_url!.url.startsWith("data:image/jpeg;base64,")).toBe(true);
      expect(body).not.toHaveProperty("plugins");
    }
  });

  it("the schema closes every object and requires every property", () => {
    const walk = (node: unknown): void => {
      if (typeof node !== "object" || node === null) return;
      const object = node as Record<string, unknown>;
      if (object.type === "object") {
        expect(object.additionalProperties).toBe(false);
        expect([...(object.required as string[])].sort()).toEqual(Object.keys(object.properties as object).sort());
      }
      Object.values(object).forEach(walk);
    };
    walk(UPLOAD_SCHEMA);
  });

  it("has at most 16 nullable or union fields, Anthropic's limit (a 17th was a 400)", () => {
    let unions = 0;
    const walk = (node: unknown): void => {
      if (typeof node !== "object" || node === null) return;
      const object = node as Record<string, unknown>;
      if (Array.isArray(object.type) || Array.isArray(object.anyOf)) unions++;
      Object.values(object).forEach(walk);
    };
    walk(UPLOAD_SCHEMA);
    expect(unions).toBeLessThanOrEqual(16);
  });
});

describe("what a file is, from its bytes", () => {
  it.each([
    ["hs-football-roster.pdf", "pdf"],
    ["hs-football-roster.png", "png"],
    ["hs-football-roster.webp", "webp"],
    ["hs-football-roster.heic", "heic"],
    ["hs-football-roster.xlsx", "xlsx"],
    ["hs-football-roster.csv", "csv"],
    ["hs-football-roster.txt", "text"],
  ])("%s is %s", (name, type) => {
    expect(detectType(fixture(name))).toBe(type);
  });

  it("a JPEG is a JPEG", () => {
    expect(detectType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]))).toBe("jpeg");
  });

  it("anything else isn't taken: a PowerPoint, a plain zip, binary", () => {
    const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...new TextEncoder().encode("ppt/presentation.xml")]);
    expect(detectType(zip)).toBeNull();
    expect(detectType(new Uint8Array([0x00, 0x01, 0x02, 0xff]))).toBeNull();
    expect(detectType(new Uint8Array([0x41, 0x01, 0x02, 0x42]))).toBeNull();
  });
});

describe("text in other encodings", () => {
  it("reads Excel-on-Windows CSVs (Windows-1252) and Notepad's UTF-16", () => {
    const cp1252 = new Uint8Array([
      ...new TextEncoder().encode("#,Name\n7,Jos"),
      0xe9,
      ...new TextEncoder().encode(" Mu"),
      0xf1,
      ...new TextEncoder().encode("oz\n"),
    ]);
    expect(detectType(cp1252)).toBe("csv");
    expect(decodeText(cp1252)).toBe("#,Name\n7,José Muñoz\n");
    const utf16 = new Uint8Array([0xff, 0xfe, ...[..."#7 Zoë Marchetti"].flatMap((ch) => [ch.charCodeAt(0), 0])]);
    expect(detectType(utf16)).toBe("text");
    expect(decodeText(utf16)).toBe("#7 Zoë Marchetti");
  });

  it("sends the decoded text, not the raw bytes", async () => {
    const [part] = await prepare(new Uint8Array([...new TextEncoder().encode("7 Jos"), 0xe9]), "text");
    expect(part).toEqual({ type: "text", text: "7 José" });
  });
});

describe("getting files ready", () => {
  it("refuses a text file too long to read", async () => {
    await expect(prepare(new TextEncoder().encode("a,b\n".repeat(MAX_FILE_TEXT_CHARS)), "csv")).rejects.toMatchObject({ code: "file_too_long" });
  });

  it("puts a see-through picture on white, not black", async () => {
    const sharp = (await import("sharp")).default;
    const clear = await sharp({ create: { width: 10, height: 10, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .png()
      .toBuffer();
    const [part] = await prepare(new Uint8Array(clear), "png");
    const url = (part as { image_url: { url: string } }).image_url.url;
    const { data } = await sharp(Buffer.from(url.split(",")[1], "base64"))
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect(data[0]).toBeGreaterThan(240);
  });

  it("a spreadsheet keeps 0 and 00 apart, sheet by sheet", async () => {
    const text = await spreadsheetText(Buffer.from(fixture("hs-football-roster.xlsx")));
    const lines = text.split("\n");
    expect(lines[0]).toMatch(/^=== sheet: .+ ===$/);
    expect(lines[1]).toBe("# | First | Last | Pos | Gr | Ht | Wt");
    expect(lines[2].startsWith("0 | Marcus | Okafor")).toBe(true);
    expect(lines[3].startsWith("00 | Dante | Velasquez")).toBe(true);
  });

  it("a photo is shrunk to at most 2000 px", async () => {
    const sharp = (await import("sharp")).default;
    const big = await sharp({ create: { width: 4000, height: 3000, channels: 3, background: "#fff" } })
      .jpeg()
      .toBuffer();
    const [part] = await prepare(new Uint8Array(big), "jpeg");
    const url = (part as { image_url: { url: string } }).image_url.url;
    const meta = await sharp(Buffer.from(url.split(",")[1], "base64")).metadata();
    expect(Math.max(meta.width!, meta.height!)).toBe(2000);
  });
});

describe("one file at a time", () => {
  it("a bad file fails alone, with its code; the others still read", async () => {
    // The CSV's call fails. Files are read largest first, so the fake answers by content, not by order.
    const { client } = fakeOpenRouter((body) => (JSON.stringify(body).includes("#,First,Last") ? 503 : roster([person("1", "A", "B")])));
    const { result } = await readUpload(
      [{ bytes: fixture("hs-football-roster.csv") }, { bytes: fixture("hs-football-roster.txt") }, { bytes: new Uint8Array([0, 1, 2]) }],
      {
        client,
      },
    );
    expect(result.files.map((file) => (file.ok ? "ok" : file.code))).toEqual(["ai_overloaded", "ok", "unsupported_type"]);
  });

  it("names the failures: too large, empty, cut off, nothing found, a bad answer", async () => {
    const replies: Record<string, unknown> = { "roster one": { cut: true }, "roster two": empty, "roster three": "not json" };
    const fetcher = vi.fn(async (_url: string, init: RequestInit) => {
      const sent = String(init.body);
      const reply = replies[Object.keys(replies).find((key) => sent.includes(key))!];
      if (typeof reply === "object" && reply !== null && "cut" in reply)
        return Response.json({ choices: [{ finish_reason: "length", message: { content: "{" } }] });
      return Response.json({ choices: [{ finish_reason: "stop", message: { content: typeof reply === "string" ? reply : JSON.stringify(reply) } }] });
    });
    const client = createOpenRouterClient("k", fetcher as unknown as typeof fetch);
    const text = (s: string) => ({ bytes: new TextEncoder().encode(s), pasted: true });
    const { result } = await readUpload(
      [{ bytes: new Uint8Array(MAX_FILE_BYTES + 1) }, { bytes: new Uint8Array(0) }, text("roster one"), text("roster two"), text("roster three")],
      { client },
    );
    expect(result.files.map((file) => (file.ok ? "ok" : file.code))).toEqual(["file_too_large", "empty_file", "cut_off", "nothing_found", "bad_answer"]);
  });

  it("doesn't start a call once the read's time is nearly gone (preparing files counts too)", async () => {
    const { client, fetcher } = fakeOpenRouter(() => roster([person("1", "A", "B")]));
    const { result } = await readUpload([{ bytes: fixture("hs-football-roster.csv") }], { client, timeoutMs: 1000 });
    expect(result.files[0]).toMatchObject({ ok: false, code: "ai_timeout" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("returns what was read and adds up what it cost", async () => {
    const { client } = fakeOpenRouter(() => ({
      ...roster([person("00", "Dante", "Velasquez", { pronunciation: "vel-ah-SKEZ" })], "Lakeview High School"),
      team: { school: "Lakeview High School", mascot: "Lakers", level: "varsity", sport: "Football", sport_code: "football", season: "26-27" },
    }));
    const { result, totals } = await readUpload([{ bytes: fixture("hs-football-roster.csv") }, { bytes: fixture("hs-football-roster.txt") }], { client });
    expect(result.files[0]).toMatchObject({ ok: true, source: "csv", kinds: ["roster"], players: [{ number: "00", pronunciation: "vel-ah-SKEZ" }] });
    // The team, for onboarding screen 3: the school without "High School", the season tidied.
    expect(result.files[0]).toMatchObject({ team: { school: "Lakeview", mascot: "Lakers", sportCode: "football", season: "2026-27" } });
    expect(totals).toEqual({ inputTokens: 4000, outputTokens: 800, cachedTokens: 0, costUsd: 0.04 });
  });
});

describe("the answer is checked", () => {
  it("drops nameless rows, trims, and pads a short stats row with blanks", () => {
    const checked = answer({
      ...empty,
      kinds: ["stats", "nonsense"],
      players: [person(" 7 ", "  Owen ", "Harrow"), person("8", "", "")],
      stats: [{ name: "Rushing", columns: ["ATT", "YDS", "TD"], rows: [{ number: "7", first: "Owen", last: "Harrow", values: ["12"] }] }],
    });
    expect(checked.kinds).toEqual(["stats"]);
    expect(checked.players).toHaveLength(1);
    expect(checked.players[0]).toMatchObject({ number: "7", first: "Owen" });
    expect(checked.stats[0].rows[0].values).toEqual(["12", null, null]);
  });

  it("isn't an answer when it isn't an object", () => {
    expect(normalizeAnswer([])).toBeNull();
    expect(normalizeAnswer("x")).toBeNull();
  });
});

describe("the team", () => {
  it("never keeps HS or High School in a name, and keeps Prep", () => {
    expect(cleanTeamName("Lakeview High School")).toBe("Lakeview");
    expect(cleanTeamName("Roosevelt HS")).toBe("Roosevelt");
    expect(cleanTeamName("South East H.S.")).toBe("South East");
    expect(cleanTeamName("Saint Brendan Prep")).toBe("Saint Brendan Prep");
    expect(cleanTeamName("Highland")).toBe("Highland");
    expect(cleanTeamName("Lakeview Highschool")).toBe("Lakeview");
    expect(cleanTeamName("Lakeview High-School")).toBe("Lakeview");
    expect(cleanTeamName("HSA Charter")).toBe("HSA Charter");
  });

  it("reads a season however it's printed, and refuses what isn't one", () => {
    expect(seasonOf("2026-27")).toBe("2026-27");
    expect(seasonOf("26-27")).toBe("2026-27");
    expect(seasonOf("2026-2027")).toBe("2026-27");
    expect(seasonOf("2026–27")).toBe("2026-27");
    expect(seasonOf("2026")).toBeNull();
    expect(seasonOf("2026-29")).toBeNull();
  });

  it("a nickname printed with the place comes off the school (Jed, Dec 1: the Rams)", () => {
    expect(withoutMascot("Los Angeles Rams", "Rams")).toBe("Los Angeles");
    expect(withoutMascot("Lakeview lakers", "Lakers")).toBe("Lakeview");
    expect(withoutMascot("Lakeview", "Lakers")).toBe("Lakeview");
    expect(withoutMascot("Rams", "Rams")).toBe("Rams");
    expect(withoutMascot("Lakeview", null)).toBe("Lakeview");
    const answer = normalizeAnswer({
      kinds: ["roster"],
      team: { school: "Los Angeles Rams", mascot: "Rams", color: "#003594" },
      players: [],
      stats: [],
      schedule: [],
    });
    expect(answer?.team).toMatchObject({ school: "Los Angeles", mascot: "Rams", color: "#003594" });
  });

  it("keeps a color only when it's one", () => {
    expect(colorOf("#003594")).toBe("#003594");
    expect(colorOf("FFD100")).toBe("#ffd100");
    expect(colorOf("navy")).toBeNull();
    expect(colorOf("#fff")).toBeNull();
    expect(colorOf("")).toBeNull();
  });

  it("the season a date falls in starts in August", () => {
    expect(currentSeason(new Date("2026-12-01T12:00:00Z"))).toBe("2026-27");
    expect(currentSeason(new Date("2027-03-01T12:00:00Z"))).toBe("2026-27");
    expect(currentSeason(new Date("2027-08-02T12:00:00Z"))).toBe("2027-28");
  });
});

describe("problems", () => {
  const codes = (problems: ReturnType<typeof findProblems>) => problems.map((problem) => problem.code);

  it("a number has a digit in it: TBD and a dash are no number, and a # or a star around one goes", () => {
    const player = (number: string) => ({
      number,
      first: "Ann",
      last: "Bell",
      position: "",
      grade: "",
      height: "",
      weight: "",
      pronunciation: "",
      highSchool: "",
    });
    const read = answer({ kinds: ["roster"], players: ["TBD", "-", "N/A", "#12", "7*", "00", "4/14"].map(player) });
    expect(read.players.map(({ number }) => number)).toEqual([null, null, null, "12", "7", "00", "4/14"]);
  });

  it("flags a number used twice, but 0 and 00 are different numbers", () => {
    const problems = findProblems([
      { index: 0, answer: answer(roster([person("0", "A", "One"), person("00", "B", "Two"), person("7", "Owen", "Harrow"), person("7", "Wesley", "Harrow")])) },
    ]);
    expect(problems).toEqual([
      {
        code: "duplicate_number",
        number: "7",
        players: [
          { file: 0, player: 2 },
          { file: 0, player: 3 },
        ],
      },
    ]);
  });

  it("doesn't flag the same number in two different rosters", () => {
    expect(
      findProblems([
        { index: 0, answer: answer(roster([person("7", "A", "B")])) },
        { index: 1, answer: answer(roster([person("7", "C", "D")])) },
      ]),
    ).toEqual([]);
  });

  it("finds a stats name that isn't on the roster, matching number and surname, accents and suffixes aside", () => {
    const files = [
      {
        index: 0,
        answer: answer(
          roster([person("7", "Owen", "Harrow"), person("7", "Wesley", "Harrow"), person("14", "Zoë", "Marchetti"), person("77", "Grant", "Delacroix Jr.")]),
        ),
      },
      {
        index: 1,
        answer: answer(
          stats([
            statRow("7", "Wesley", "Harrow"),
            statRow("14", "Zoe", "MARCHETTI"),
            statRow("77", "Grant", "Delacroix"),
            statRow("40", "Jordyn", "Achebe"),
            statRow("8", "Owen", "Harrow"),
          ]),
        ),
      },
    ];
    expect(findProblems(files).filter((problem) => problem.code === "not_on_roster")).toEqual([
      { code: "not_on_roster", row: { file: 1, table: 0, row: 3 } },
      { code: "not_on_roster", row: { file: 1, table: 0, row: 4 } },
    ]);
  });

  it("checks nothing against a roster that isn't there", () => {
    expect(findProblems([{ index: 0, answer: answer(stats([statRow("40", "Jordyn", "Achebe")])) }])).toEqual([]);
  });

  it("doesn't report players with no stats (Jed, Dec 1)", () => {
    const files = [
      { index: 0, answer: answer(roster([person("1", "A", "Alpha"), person("2", "B", "Beta")])) },
      { index: 1, answer: answer(stats([statRow("1", "A", "Alpha")])) },
    ];
    expect(findProblems(files)).toEqual([]);
  });

  it("flags JV and varsity of the same school", () => {
    const problems = findProblems([
      { index: 0, answer: answer(roster([person("1", "A", "B")], "Lakeview", "varsity")) },
      { index: 1, answer: answer(roster([person("2", "C", "D")], "Lakeview High School", "jv")) },
    ]);
    expect(problems).toEqual([{ code: "level_mismatch", files: [0, 1] }]);
  });

  it("flags a file about another school, not one about the same school by another name", () => {
    const problems = findProblems([
      { index: 0, answer: answer(roster([person("1", "Amara", "Delgado")], "Orange Coast College")) },
      { index: 1, answer: answer(stats([statRow("1", "Amara", "Delgado")], "OCC")) },
      { index: 2, answer: answer(stats([statRow("5", "Renata", "Voss")], "Northgate")) },
    ]);
    expect(codes(problems)).toEqual(["not_on_roster", "different_team"]);
    expect(problems[1]).toEqual({ code: "different_team", files: [2] });
  });

  it("flags another sport when a page never prints its school", () => {
    const basketball = {
      ...empty,
      kinds: ["schedule"],
      team: { school: null, level: null, sport: "Women's Basketball" },
      schedule: [{ date: null, opponent: "X", score: null, site: null, league: null }],
    };
    const problems = findProblems([
      { index: 0, answer: answer(roster([person("1", "A", "B")], "Crescenta Valley")) },
      { index: 1, answer: answer(basketball) },
      { index: 2, answer: answer({ ...basketball, team: { school: null, level: null, sport: "football" } }) },
    ]);
    expect(problems).toEqual([{ code: "different_team", files: [1] }]);
    expect(sameSport("Basketball", "Women's Basketball")).toBe(true);
  });

  it("the same school by another name", () => {
    expect(sameSchool("Los Angeles Mission", "LA Mission")).toBe(true);
    expect(sameSchool("Orange Coast", "OCC")).toBe(true);
    // A team page that prints "LA Mission" and its short name "LAMC" (Jed's upload, Dec 8) is one school.
    expect(sameSchool("LA Mission", "LAMC")).toBe(true);
    expect(sameSchool("Santa Ana", "SAC")).toBe(true);
    expect(sameSchool("Santa Monica", "SAC")).toBe(false);
    expect(sameSchool("Roosevelt", "Crescenta Valley")).toBe(false);
    expect(sameSchool("St. Brendan", "Saint Brendan Prep")).toBe(true);
    expect(sameSchool("Lakeview", "Lakeview High School")).toBe(true);
    // One shared word isn't the same school.
    expect(sameSchool("Santa Ana", "Santa Monica")).toBe(false);
    expect(sameSchool("Crescenta Valley", "Valley Christian")).toBe(false);
    expect(sameSchool("St. Mary's", "St. John's")).toBe(false);
  });

  it("flags a name the model couldn't read clearly", () => {
    expect(findProblems([{ index: 3, answer: answer(roster([person("1", "A", "B"), person("2", "?", "Smi--", { unsure: true })])) }])).toEqual([
      { code: "unsure_name", player: { file: 3, player: 1 } },
    ]);
  });
});

describe("in memory only, codes only (TECH_RULES 3 and 4)", () => {
  it("never writes a file, and the log never carries a name", async () => {
    // A fresh temp folder for the run, and the repo's own folder: neither gains a file.
    const savedTmp = process.env.TMPDIR;
    const tmp = mkdtempSync(join(savedTmp ?? "/tmp", "upload-test-"));
    process.env.TMPDIR = tmp;
    const repoBefore = readdirSync(process.cwd()).sort();
    const logs: string[] = [];
    for (const level of ["log", "info", "warn", "error"] as const) {
      vi.spyOn(console, level).mockImplementation((...args: unknown[]) => void logs.push(args.map(String).join(" ")));
    }
    let n = 0;
    const { client } = fakeOpenRouter(() => (n++ === 0 ? 500 : roster([person("0", "Marcus", "Okafor")])));
    await readUpload(
      ["csv", "pdf", "xlsx", "png", "heic"].map((ext) => ({ bytes: fixture(`hs-football-roster.${ext}`) })),
      { client },
    );
    process.env.TMPDIR = savedTmp;
    expect(readdirSync(tmp)).toEqual([]);
    rmSync(tmp, { recursive: true });
    expect(readdirSync(process.cwd()).sort()).toEqual(repoBefore);
    expect(logs.length).toBeGreaterThan(0);
    expect(logs.join("\n")).not.toMatch(/Okafor|Marcus|Velasquez|Lakeview/);
  });
});

describe("the team's coach and storylines in an answer (Jed, Dec 3)", () => {
  const base = { kinds: [], players: [], stats: [], schedule: [] };
  it("keeps the coach without the word Coach, and up to 8 trimmed storylines without repeats", () => {
    const lines = ["  Won 9 straight at home ", "Won 9 straight at home", ...Array.from({ length: 10 }, (_, i) => `Line ${i}`)];
    const a = answer({ ...base, team: { school: "Lakeview", coach: "Coach  Renata Vasquez", storylines: lines } });
    expect(a.team.coach).toBe("Renata Vasquez");
    expect(a.team.storylines).toHaveLength(8);
    expect(a.team.storylines[0]).toBe("Won 9 straight at home");
    expect(a.team.storylines[1]).toBe("Line 0");
  });
  it("gives null and an empty list when the file has neither, or the model sends the wrong types", () => {
    expect(answer({ ...base, team: { coach: "", storylines: [] } }).team).toMatchObject({ coach: null, storylines: [] });
    expect(answer({ ...base, team: { coach: 7, storylines: "Won 9" } }).team).toMatchObject({ coach: "7", storylines: [] });
  });
});

describe("a player's high school (Jed, Dec 8)", () => {
  it("is read when the file gives one, and null when it doesn't", () => {
    const players = answer({
      players: [
        { first: "Jo", last: "Ruiz", high_school: " Lincoln " },
        { first: "Al", last: "Wu", high_school: "" },
      ],
    }).players;
    expect(players.map((p) => p.highSchool)).toEqual(["Lincoln", null]);
  });

  it("survives the round trip: a read result sent back and cleaned again keeps it", () => {
    const read = answer({ players: [{ first: "Jo", last: "Ruiz", high_school: "Lincoln" }] });
    expect(answer(JSON.parse(JSON.stringify(read))).players[0].highSchool).toBe("Lincoln");
  });

  it("becomes a tile fact: HS added unless the name already says school", () => {
    expect(highSchoolFact("Lincoln")).toBe("Lincoln HS");
    expect(highSchoolFact("Lincoln HS")).toBe("Lincoln HS");
    expect(highSchoolFact("Central High School")).toBe("Central High School");
    expect(highSchoolFact("St. Mary's Prep")).toBe("St. Mary's Prep");
    expect(highSchoolFact("  ")).toBeNull();
    expect(highSchoolFact(null)).toBeNull();
    expect(highSchoolFact("x".repeat(200))).toHaveLength(80);
  });
});
