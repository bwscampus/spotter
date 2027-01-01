import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readWithEngine } from "@/components/onboarding/uploadTeam";
import { OFFLINE } from "@/lib/uploadWhy";

// What the browser settles before it sends anything (Dec 30): a movie dropped by mistake was sent whole over the gym's
// wifi, then turned away, and with no wifi at all the page said to try again in a moment.

const file = (name: string, megabytes: number) => {
  const one = new File(["x"], name);
  Object.defineProperty(one, "size", { value: megabytes * 1024 * 1024 });
  return one;
};
const fetched = vi.fn();

beforeEach(() => {
  fetched
    .mockReset()
    .mockImplementation(async (_url: string, init: { body: FormData }) =>
      Response.json({ files: init.body.getAll("file").map((_, index) => ({ index, ok: true, kinds: ["roster"] })) }),
    );
  vi.stubGlobal("fetch", fetched);
});
afterEach(() => vi.unstubAllGlobals());

describe("sending an upload", () => {
  it("a file over 20 MB isn't sent, and the others are, each answered in its own place", async () => {
    const sent = await readWithEngine([file("movie.mov", 300), file("roster.pdf", 1)], null);
    expect(fetched.mock.calls[0][1].body.getAll("file")).toHaveLength(1);
    expect(sent.ok && sent.files).toMatchObject([
      { index: 0, ok: false, code: "file_too_large" },
      { index: 1, ok: true },
    ]);
  });

  it("nothing is sent when every file is too big, there are too many, or too much together", async () => {
    expect(await readWithEngine([file("movie.mov", 300)], null)).toMatchObject({ ok: true, files: [{ code: "file_too_large" }] });
    expect(
      await readWithEngine(
        Array.from({ length: 11 }, () => file("a.pdf", 1)),
        null,
      ),
    ).toEqual({ ok: false, message: "Upload up to 10 files at a time." });
    expect(
      await readWithEngine(
        Array.from({ length: 6 }, () => file("a.pdf", 19)),
        null,
      ),
    ).toMatchObject({ ok: false, message: expect.stringContaining("90 MB") });
    expect(fetched).not.toHaveBeenCalled();
  });

  it("with no connection, says so", async () => {
    vi.stubGlobal("navigator", { onLine: false });
    fetched.mockRejectedValue(new TypeError("Failed to fetch"));
    expect(await readWithEngine([file("roster.pdf", 1)], null)).toEqual({ ok: false, message: OFFLINE, again: true });
  });
});
