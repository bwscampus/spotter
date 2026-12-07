import { connection } from "next/server";
import { parseBatch } from "@/lib/analytics/events";
import { readSession } from "@/lib/server/auth";
import { takeToken } from "@/lib/server/rateLimit";
import { eventEnv, insertEvents } from "@/lib/server/repo/events";
import { NO_STORE, clientIp, forbidden, isSameOrigin } from "@/lib/server/request";
import { readJsonBody } from "@/lib/usage/body";

// =============================================================================
// The browser's analytics batches (SPEC, Usage Analytics; lib/analytics/track.ts).
// Same-origin only. A signed-in account's events carry its id from the session,
// never from the body. A visitor who isn't signed in may send only the four
// visitor events, which are kept with no account (0055).
//
// It always answers 204 once the request is same-origin and readable: a browser
// has nothing to do with a failure, and nothing waits on this.
// =============================================================================

const MAX_BODY_BYTES = 64 * 1024;
const done = () => new Response(null, { status: 204, headers: NO_STORE });

export async function POST(request: Request) {
  await connection();
  if (!isSameOrigin(request)) return forbidden();
  const env = eventEnv();
  if (!env) return done();

  const body = await readJsonBody(request, MAX_BODY_BYTES);
  if (body.kind !== "ok") return Response.json({ ok: false, code: "unreadable" }, { status: 400, headers: NO_STORE });

  let ownerId: string | null = null;
  try {
    ownerId = (await readSession(request.headers))?.id ?? null;
  } catch {
    return done();
  }
  if (!ownerId && !takeToken("visitorEvents", clientIp(request))) return done();

  const batch = parseBatch(body.value, new Date(), ownerId !== null);
  if (!batch) return Response.json({ ok: false, code: "unreadable" }, { status: 400, headers: NO_STORE });
  try {
    await insertEvents(ownerId, batch.sessionId, batch.events, env);
  } catch (error) {
    // The daily caps (0055) end up here too. A code only, never the events.
    console.warn(`[events] batch not kept (${(error as { code?: string })?.code ?? "threw"})`);
  }
  return done();
}
