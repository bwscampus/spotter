import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { NO_DATABASE, hasDatabase, signIn } from "./helpers";

// The upload engine's route in the real Next server (Phase 3): its guards
// always, and, with UPLOAD_E2E_LIVE=1 and an OpenRouter key in .env.local, a
// real read of a PDF, a spreadsheet, a picture and an iPhone photo, so the
// image and spreadsheet libraries are known to work inside the built server.
// The files are made up (scripts/make-upload-fixtures.mjs).

const fixture = (name: string) => ({ name, mimeType: "application/octet-stream", buffer: readFileSync(`test/fixtures/uploads/${name}`) });

test.describe("POST /api/uploads/read", () => {
  test.skip(!hasDatabase(), NO_DATABASE);

  test("turns away a signed-out visitor and another site's page", async ({ page, baseURL }) => {
    const signedOut = await page.request.post("/api/uploads/read", { headers: { Origin: baseURL! }, multipart: { text: "#7 Owen Harrow" } });
    expect(signedOut.status()).toBe(401);
    const crossSite = await page.request.post("/api/uploads/read", { headers: { Origin: "https://elsewhere.example" }, multipart: { text: "#7 Owen Harrow" } });
    expect(crossSite.status()).toBe(403);
  });

  test("reads a PDF, a spreadsheet, a picture and an iPhone photo for a signed-in account", async ({ page, baseURL }) => {
    await signIn(page);
    const empty = await page.request.post("/api/uploads/read", { headers: { Origin: baseURL! }, multipart: { text: " " } });
    expect(await empty.json()).toMatchObject({ code: "nothing_to_read" });

    test.skip(process.env.UPLOAD_E2E_LIVE !== "1", "Set UPLOAD_E2E_LIVE=1 to read for real (spends a few cents through OpenRouter).");
    const form = new FormData();
    for (const name of ["hs-football-roster.pdf", "hs-football-roster.xlsx", "hs-football-roster.png", "hs-football-roster.heic"]) {
      const file = fixture(name);
      form.append("file", new Blob([file.buffer]), name);
    }
    const response = await page.request.post("/api/uploads/read", { headers: { Origin: baseURL! }, multipart: form });
    test.skip(response.status() === 503, "No OPENROUTER_API_KEY in this server's environment.");
    expect(response.status()).toBe(200);
    const body = (await response.json()) as {
      files: { ok: boolean; source: string; kinds?: string[]; players?: { number: string | null }[] }[];
      problems: { code: string }[];
    };
    expect(body.files.map((file) => [file.ok, file.source])).toEqual([
      [true, "pdf"],
      [true, "xlsx"],
      [true, "png"],
      [true, "heic"],
    ]);
    for (const file of body.files) {
      expect(file.kinds).toContain("roster");
      expect(file.players!.map((player) => player.number)).toEqual(expect.arrayContaining(["0", "00", "77"]));
    }
    expect(body.problems.filter((problem) => problem.code === "duplicate_number")).toHaveLength(4);
  });
});
