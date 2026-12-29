import { feedPath, folderIn, parseFeed, readSidearm, sameSite, schoolPageUrl, type SchoolPage } from "@/lib/live/stats/sidearm";
import type { FeedProblem, Read } from "@/lib/live/stats/view";
import { readPublic } from "./publicHost";
import type { SessionUser } from "./session";

// =============================================================================
// Live stats from SIDEARM (Jed, Dec 29), server only: who may use them, and the
// one place that asks for them. The path is always built here and the host is
// one of SIDEARM's. A school's own site is read once, to find its feed, through
// ./publicHost.ts, and never gets the key. Redirects aren't followed, and answers are kept in memory a few
// seconds, so any number of open boards is one request. Nothing is stored.
// Logs carry a code, never a name, a number or an address (TECH_RULES 4).
// =============================================================================

type Env = Record<string, string | undefined>;

/** Only the accounts in LIVE_STATS_ACCOUNTS (comma separated), with a proven email. Unset: nobody. */
export function mayUseLiveStats(user: Pick<SessionUser, "email" | "emailVerified"> | null | undefined, env: Env = process.env): boolean {
  if (!user?.emailVerified || !user.email) return false;
  const allowed = (env.LIVE_STATS_ACCOUNTS ?? "").split(",").map((address) => address.trim().toLowerCase());
  return allowed.includes(user.email.trim().toLowerCase());
}

const HOST = /^([a-z0-9-]+\.)*(sidearmstats|sidearmsports)\.com$/;

/** Where a feed is, or null when the settings name somewhere that isn't SIDEARM. */
export function feedUrl(feed: string, env: Env = process.env): URL | null {
  const parts = parseFeed(feed);
  if (!parts) return null;
  try {
    const base = new URL(env.SIDEARM_API_BASE_URL?.trim() || "https://sidearmstats.com");
    // A stand-in for the browser tests, never on Railway.
    const local = !env.RAILWAY_ENVIRONMENT_NAME && base.hostname === "127.0.0.1";
    if (!local && (base.protocol !== "https:" || !HOST.test(base.hostname) || base.port)) return null;
    return new URL(base.pathname.replace(/\/+$/, "") + feedPath(parts), base.origin);
  } catch {
    return null;
  }
}

/** The key's header: SIDEARM_API_KEY_HEADER is "X-API-Key" (the default) or "Authorization: Bearer". No key: no header, for the public feed. */
export function keyHeader(env: Env = process.env): Record<string, string> {
  const key = env.SIDEARM_API_KEY?.trim();
  if (!key) return {};
  const [name, scheme] = (env.SIDEARM_API_KEY_HEADER?.trim() || "X-API-Key").split(":").map((part) => part.trim());
  return { [name]: scheme ? `${scheme} ${key}` : key };
}

// TUNING: under the board's 10 seconds, so each round gets fresh numbers.
const KEEP_MS = 8_000;
const TIMEOUT_MS = 6_000;
const MAX_BYTES = 3 * 1024 * 1024;
const MAX_FEEDS = 50;

type Kept = { askedAt: number; asking: Promise<Read | FeedProblem>; good: Read | null; body: string };
const kept = new Map<string, Kept>();

/** For tests. */
export const forgetFeeds = () => kept.clear();

/** The feed's newest numbers. When it fails, the last good ones with the reason, or the reason alone. */
export function readFeed(feed: string, now = Date.now()): Promise<Read | FeedProblem> {
  const had = kept.get(feed);
  if (had && now - had.askedAt < KEEP_MS) return had.asking;
  if (!had && kept.size >= MAX_FEEDS) kept.delete(kept.keys().next().value as string);
  const entry: Kept = { askedAt: now, asking: Promise.resolve("unreachable" as const), good: had?.good ?? null, body: had?.body ?? "" };
  entry.asking = ask(feed).then((got) => {
    if (typeof got === "string") {
      console.warn(`[StatCast] Live stats not read (${got}).`);
      return entry.good ? { ...entry.good, problem: got } : got;
    }
    // Same words as last time: read again, but nothing new.
    const same = entry.good && got.body === entry.body;
    entry.good = { box: got.box, readAt: Date.now(), changedAt: same ? entry.good!.changedAt : Date.now(), problem: null };
    entry.body = got.body;
    return entry.good;
  });
  kept.set(feed, entry);
  return entry.asking;
}

/**
 * The feed behind a live stats page on a school's own site: the page names the school at SIDEARM, and the feed under that
 * name has to name this same site back. Read once, when an address is checked or saved; the board only ever asks SIDEARM.
 */
export async function findFeed(school: SchoolPage): Promise<{ feed: string } | { problem: FeedProblem | "no_feed" }> {
  let html: string;
  try {
    const { status, body } = await readPublic(schoolPageUrl(school), { timeout: TIMEOUT_MS, max: MAX_BYTES });
    if (status !== 200) return { problem: "no_feed" };
    html = body.toString("utf8");
  } catch (error) {
    console.warn(`[StatCast] School live stats page not read (${(error as { code?: string }).code ?? "failed"}).`);
    return { problem: "no_feed" };
  }
  const folder = folderIn(html);
  if (!folder) return { problem: "no_feed" };
  const feed = `${folder}/${school.sport}`;
  const read = await readFeed(feed);
  if (typeof read === "string") return { problem: read };
  return sameSite(read.box.site, school.host) ? { feed } : { problem: "no_feed" };
}

/** SIDEARM's own host: the only one the key is ever sent to. */
async function readSidearmHost(url: URL): Promise<{ status: number; body: Buffer }> {
  const response = await fetch(url, {
    headers: { Accept: "application/json", ...keyHeader() },
    redirect: "manual",
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.status !== 200 || !response.body) return { status: response.status, body: Buffer.alloc(0) };
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength;
    if (size > MAX_BYTES) throw Object.assign(new Error("too big"), { code: "TOOBIG" });
    chunks.push(chunk);
  }
  return { status: 200, body: Buffer.concat(chunks) };
}

async function ask(feed: string): Promise<{ box: Read["box"]; body: string } | FeedProblem> {
  const url = feedUrl(feed);
  if (!url) return "unreachable";
  try {
    const { status, body } = await readSidearmHost(url);
    if (status === 404) return "not_found";
    if (status === 401 || status === 403) return "refused";
    if (status !== 200) return "unreachable";
    let json: unknown;
    try {
      json = JSON.parse(new TextDecoder().decode(body).replace(/^\uFEFF/, ""));
    } catch {
      return "unreadable";
    }
    const box = readSidearm(json);
    return box ? { box, body: JSON.stringify(box) } : "unreadable";
  } catch (error) {
    const { name, code } = error as { name?: string; code?: string };
    return code === "TOOBIG"
      ? "unreadable"
      : name === "TimeoutError" || (error as { cause?: { name?: string } }).cause?.name === "TimeoutError"
        ? "timeout"
        : "unreachable";
  }
}
