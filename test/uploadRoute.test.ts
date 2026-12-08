import { beforeEach, describe, expect, it, vi } from "vitest";

// The upload endpoint's guards, with the account gate, the spend guard and the
// reader faked: same origin first, then a verified account, the body limits,
// the key, then the spend guard, and usage always finished.

const gate = vi.hoisted(() => ({ result: { ok: true, user: { id: "u1" } } as unknown }));
const usage = vi.hoisted(() => ({ begin: vi.fn(), finish: vi.fn() }));
const reader = vi.hoisted(() => ({ read: vi.fn() }));

vi.mock("@/lib/server/auth", () => ({ requireVerifiedUser: async () => gate.result }));
vi.mock("@/lib/server/usage", () => ({ beginUsage: usage.begin, finishUsage: usage.finish }));
vi.mock("@/lib/upload/read", () => ({ readUpload: reader.read }));

const { POST } = await import("@/app/api/uploads/read/route");

function upload(fields: Array<[string, string | Blob]>, headers: Record<string, string> = { "sec-fetch-site": "same-origin" }) {
  const form = new FormData();
  for (const [name, value] of fields) form.append(name, value);
  return new Request("http://localhost/api/uploads/read", { method: "POST", body: form, headers });
}

const csv = () => new Blob(["#,First,Last\n7,Owen,Harrow\n"], { type: "text/csv" });

beforeEach(() => {
  gate.result = { ok: true, user: { id: "u1" } };
  usage.begin.mockReset().mockResolvedValue({ ok: true, ticket: { id: "t" } });
  usage.finish.mockReset().mockResolvedValue(undefined);
  reader.read.mockReset().mockResolvedValue({
    result: { files: [{ index: 0, ok: true, source: "csv", kinds: ["roster"], players: [], stats: [], schedule: [] }], problems: [] },
    totals: { inputTokens: 10, outputTokens: 5, cachedTokens: 0, costUsd: 0.01 },
  });
  vi.stubEnv("OPENROUTER_API_KEY", "test-key");
});

describe("POST /api/uploads/read", () => {
  it("refuses another site's page", async () => {
    const response = await POST(upload([["file", csv()]], { "sec-fetch-site": "cross-site" }));
    expect(response.status).toBe(403);
    expect(reader.read).not.toHaveBeenCalled();
  });

  it("refuses when the account gate says no", async () => {
    gate.result = { ok: false, response: Response.json({ code: "signed_out" }, { status: 401 }) };
    expect((await POST(upload([["file", csv()]]))).status).toBe(401);
    expect(usage.begin).not.toHaveBeenCalled();
  });

  it("takes at most 10 files", async () => {
    const response = await POST(upload(Array.from({ length: 11 }, () => ["file", csv()] as [string, Blob])));
    expect(response.status).toBe(413);
    expect(await response.json()).toMatchObject({ code: "too_many_files" });
    expect(usage.begin).not.toHaveBeenCalled();
  });

  it("takes at most 90 MB of files together, with the route's own message", async () => {
    const fiveFiles = Array.from({ length: 5 }, () => ["file", new Blob([new Uint8Array(19 * 1024 * 1024)])] as [string, Blob]);
    const response = await POST(upload(fiveFiles));
    expect(response.status).toBe(413);
    expect(await response.json()).toMatchObject({ code: "upload_too_large", error: expect.stringContaining("90 MB") });
    expect(usage.begin).not.toHaveBeenCalled();
  });

  it("a file over 20 MB arrives marked too large; the others arrive whole", async () => {
    const response = await POST(
      upload([
        ["file", new Blob([new Uint8Array(21 * 1024 * 1024)])],
        ["file", csv()],
      ]),
    );
    expect(response.status).toBe(200);
    const [items] = reader.read.mock.calls[0];
    expect(items[0]).toMatchObject({ tooLarge: true });
    expect(items[0].bytes.byteLength).toBe(0);
    expect(new TextDecoder().decode(items[1].bytes)).toBe("#,First,Last\n7,Owen,Harrow\n");
  });

  it("needs a file or some text", async () => {
    const response = await POST(upload([["text", "   "]]));
    expect(await response.json()).toMatchObject({ code: "nothing_to_read" });
  });

  it("is turned off without the key, before any spending", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "");
    const response = await POST(upload([["file", csv()]]));
    expect(response.status).toBe(503);
    expect(usage.begin).not.toHaveBeenCalled();
  });

  it("answers the spend guard's refusal", async () => {
    usage.begin.mockResolvedValue({ ok: false, response: Response.json({ code: "daily_cap" }, { status: 429 }) });
    const response = await POST(upload([["file", csv()]]));
    expect(response.status).toBe(429);
    expect(reader.read).not.toHaveBeenCalled();
  });

  it("reads the files and the pasted text in order, by their bytes only, and records the cost", async () => {
    const response = await POST(
      upload([
        ["file", new File(["a,b\n1,2\n"], "Roster - Real School.csv")],
        ["text", "#3 Nico Barros QB"],
      ]),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const [items] = reader.read.mock.calls[0];
    expect(items).toHaveLength(2);
    expect(new TextDecoder().decode(items[0].bytes)).toBe("a,b\n1,2\n");
    expect(items[1]).toMatchObject({ pasted: true });
    expect(JSON.stringify(items)).not.toContain("Real School");
    expect(usage.begin).toHaveBeenCalledWith("u1", "upload");
    expect(usage.finish).toHaveBeenCalledWith(
      "u1",
      { id: "t" },
      { ok: true, provider: "openrouter", inputTokens: 10, outputTokens: 5, cachedTokens: 0, costUsd: 0.01 },
    );
  });

  it("still records usage when reading throws", async () => {
    reader.read.mockRejectedValue(new Error("boom"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await POST(upload([["file", csv()]]));
    expect(response.status).toBe(500);
    expect(usage.finish).toHaveBeenCalledWith("u1", { id: "t" }, expect.objectContaining({ ok: false }));
  });
});
