import { writeFileSync } from "node:fs";
import { it, vi } from "vitest";

// How much memory one 90 MB upload takes through the route and the reader,
// with OpenRouter faked and the body arriving 64 KB at a time like the
// network. Run it after changing how uploads are read:
//   MEMORY_OUT=/some/file npx vitest run --config vitest.eval.config.mts test/eval/memory.eval.ts
// Dec 1: +906 MB with request.formData(), about +430 MB with busboy.
vi.mock("@/lib/server/auth", () => ({ requireVerifiedUser: async () => ({ ok: true, user: { id: "u1" } }) }));
vi.mock("@/lib/server/usage", () => ({ beginUsage: async () => ({ ok: true, ticket: null }), finishUsage: async () => undefined }));

it.runIf(process.env.MEMORY_OUT)("peak memory", async () => {
  vi.stubEnv("OPENROUTER_API_KEY", "fake");
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    void String(init.body).length;
    await new Promise((r) => setTimeout(r, 300));
    return Response.json({
      choices: [
        {
          finish_reason: "stop",
          message: {
            content: JSON.stringify({
              kinds: ["roster"],
              team: { school: "", level: null, sport: "" },
              players: [{ number: "1", first: "A", last: "B", position: "", grade: "", height: "", weight: "", pronunciation: "", unsure: false }],
              stats: [],
              schedule: [],
            }),
          },
        },
      ],
    });
  });
  const { POST } = await import("@/app/api/uploads/read/route");
  const form = new FormData();
  for (const size of [20, 20, 20, 20, 9.5]) {
    const bytes = new Uint8Array(Math.floor(size * 1024 * 1024));
    bytes.set(new TextEncoder().encode("%PDF-1.7\n"));
    for (let i = 9; i < bytes.length; i += 4096) bytes[i] = i % 251;
    form.append("file", new Blob([bytes]));
  }
  // The body as the network gives it: 64 KB at a time.
  const encoded = new Response(form);
  const contentType = encoded.headers.get("content-type")!;
  const raw = new Uint8Array(await encoded.arrayBuffer());
  let at = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (at >= raw.length) return controller.close();
      controller.enqueue(raw.slice(at, at + 65536));
      at += 65536;
    },
  });
  const request = new Request("http://localhost/api/uploads/read", {
    method: "POST",
    body: stream,
    duplex: "half",
    headers: { "sec-fetch-site": "same-origin", "content-type": contentType },
  } as RequestInit);
  const mb = (n: number) => Math.round(n / 2 ** 20);
  const lines: string[] = [];
  const measure = async <T>(label: string, run: () => Promise<T>) => {
    (globalThis as { gc?: () => void }).gc?.();
    const before = process.memoryUsage();
    let peakRss = before.rss;
    let peakBuffers = before.arrayBuffers;
    const timer = setInterval(() => {
      const now = process.memoryUsage();
      peakRss = Math.max(peakRss, now.rss);
      peakBuffers = Math.max(peakBuffers, now.arrayBuffers);
    }, 2);
    const out = await run();
    clearInterval(timer);
    lines.push(
      `${label}: rss ${mb(before.rss)} -> peak ${mb(peakRss)} (+${mb(peakRss - before.rss)}), buffers ${mb(before.arrayBuffers)} -> peak ${mb(peakBuffers)} (+${mb(peakBuffers - before.arrayBuffers)})`,
    );
    return out;
  };
  const response = await measure("whole route", () => POST(request));
  const body = (await response.json()) as { files: { ok: boolean }[] };
  lines.push(`status ${response.status}, read ${body.files.filter((f) => f.ok).length}/${body.files.length}`);
  const { readUpload } = await import("@/lib/upload/read");
  const { createOpenRouterClient } = await import("@/lib/ai/openrouter");
  const items = await Promise.all(form.getAll("file").map(async (f) => ({ bytes: new Uint8Array(await (f as Blob).arrayBuffer()) })));
  await measure("readUpload alone", () => readUpload(items, { client: createOpenRouterClient("fake") }));
  writeFileSync(process.env.MEMORY_OUT!, lines.join("\n") + "\n");
});
