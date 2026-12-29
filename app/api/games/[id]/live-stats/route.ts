import { pageAddress, parseAddress, type AddressProblem } from "@/lib/live/stats/sidearm";
import { viewOf } from "@/lib/live/stats/match";
import { whyText, type LiveView } from "@/lib/live/stats/view";
import { requireVerifiedUser, type Allowed, type Refusal } from "@/lib/server/auth";
import { findFeed, mayUseLiveStats, readFeed } from "@/lib/server/liveStats";
import { getStatsGame, saveFeed, type StatsGame } from "@/lib/server/repo/liveStats";
import { NO_STORE, forbidden, isSameOrigin } from "@/lib/server/request";
import { readJsonBody } from "@/lib/usage/body";

// =============================================================================
// One game's live stats (Jed, Dec 29), for the accounts in LIVE_STATS_ACCOUNTS
// only: anyone else, and anyone else's game, is a 404 (TECH_RULES 7).
//   GET                the newest numbers from the game's saved feed
//   POST { address }   Check: what that address shows for this game. Saves nothing.
//   PUT  { address }   saves it; "" takes it off
// =============================================================================

const ADDRESS: Record<AddressProblem, string> = {
  not_an_address: "That isn't a web address. Paste the live stats page's address.",
  other_site: "Paste a SIDEARM live stats address, like yourschool.com/sidearmstats/mbball/summary.",
  no_game: "That address doesn't name a school and a basketball sport, like yourschool.com/sidearmstats/mbball/summary.",
};

const fail = (status: number, code: string, error: string) => Response.json({ ok: false, code, error }, { status, headers: NO_STORE });
const gone = () => fail(404, "not_found", "Not found.");
const broke = (error: unknown) => {
  console.error(`[StatCast] Live stats route failed (${(error as { code?: string })?.code ?? "threw"}).`);
  return fail(500, "failed", "That didn't work. Try again in a moment.");
};

async function gate(): Promise<Allowed | Refusal> {
  const found = await requireVerifiedUser();
  return found.ok && !mayUseLiveStats(found.user) ? { ok: false, response: gone() } : found;
}

async function look(feed: string, game: StatsGame): Promise<LiveView> {
  const read = await readFeed(feed);
  return typeof read === "string" ? { state: "none", why: read } : viewOf(read, game.home, game.away, game.gameDate, Date.now());
}

export async function GET(_request: Request, ctx: RouteContext<"/api/games/[id]/live-stats">) {
  const who = await gate();
  if (!who.ok) return who.response;
  try {
    const game = await getStatsGame(who.user.id, (await ctx.params).id);
    if (!game?.feed) return gone();
    return Response.json({ ok: true, view: await look(game.feed, game) }, { headers: NO_STORE });
  } catch (error) {
    return broke(error);
  }
}

async function address(request: Request): Promise<string | null> {
  const body = await readJsonBody(request, 2048);
  const value = body.kind === "ok" ? (body.value as { address?: unknown } | null)?.address : null;
  return typeof value === "string" ? value : null;
}

/** The feed an address names, or the answer that says why there isn't one. */
async function feedAt(typed: string): Promise<{ feed: string } | Response> {
  const parsed = parseAddress(typed);
  if (!parsed.ok) return fail(400, parsed.code, ADDRESS[parsed.code]);
  if ("feed" in parsed) return parsed;
  const found = await findFeed(parsed.school);
  if ("feed" in found) return found;
  return found.problem === "no_feed"
    ? fail(422, "no_feed", "No SIDEARM live stats were found on that page. Check the address, or paste the one on sidearmstats.com.")
    : fail(502, found.problem, `${whyText(found.problem)}. Try again in a moment.`);
}

export async function POST(request: Request, ctx: RouteContext<"/api/games/[id]/live-stats">) {
  if (!isSameOrigin(request)) return forbidden();
  const who = await gate();
  if (!who.ok) return who.response;
  const typed = (await address(request)) ?? "";
  try {
    // The game first: nothing is asked for one that isn't theirs.
    const game = await getStatsGame(who.user.id, (await ctx.params).id);
    if (!game) return gone();
    const found = await feedAt(typed);
    if (found instanceof Response) return found;
    return Response.json({ ok: true, address: pageAddress(found.feed), view: await look(found.feed, game) }, { headers: NO_STORE });
  } catch (error) {
    return broke(error);
  }
}

export async function PUT(request: Request, ctx: RouteContext<"/api/games/[id]/live-stats">) {
  if (!isSameOrigin(request)) return forbidden();
  const who = await gate();
  if (!who.ok) return who.response;
  const typed = await address(request);
  try {
    const { id } = await ctx.params;
    if (!(await getStatsGame(who.user.id, id))) return gone();
    const found = typed === "" ? { feed: null } : await feedAt(typed ?? "");
    if (found instanceof Response) return found;
    if (!(await saveFeed(who.user.id, id, found.feed))) return gone();
    return Response.json({ ok: true }, { headers: NO_STORE });
  } catch (error) {
    return broke(error);
  }
}
