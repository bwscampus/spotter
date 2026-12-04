import { expect, test } from "@playwright/test";

// The clean slate's smoke test: the app serves a page with its security
// headers, and the health check Railway uses answers from the database.

test("the landing page loads with its headline and its security headers", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: "Say the name. See the stats." })).toBeVisible({ timeout: 10_000 });

  const headers = response?.headers() ?? {};
  expect(headers["content-security-policy"]).toContain("wss://api.deepgram.com");
  expect(headers["permissions-policy"]).toContain("microphone=(self)");
  expect(headers["x-powered-by"]).toBeUndefined();
});

test("the health check reaches the database", async ({ request }) => {
  test.skip(!process.env.DATABASE_URL?.trim(), "DATABASE_URL is not set: point it at a migrated database (CLAUDE.md, Local database).");
  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ status: "ok" });
  expect(response.headers()["cache-control"]).toContain("no-store");
});

test("the mic capture worklet is served as a plain file", async ({ request }) => {
  const response = await request.get("/pcm-capture-worklet.js");
  expect(response.status()).toBe(200);
  expect(await response.text()).toContain("registerProcessor");
});
