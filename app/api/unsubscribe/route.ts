import { connection } from "next/server";
import { setEmailSwitch } from "@/lib/server/repo/emails";
import { NO_STORE } from "@/lib/server/request";
import { readUnsubscribeToken } from "@/lib/server/unsubscribe";
import { readJsonBody } from "@/lib/usage/body";

// =============================================================================
// Turns one kind of email off, or back on, for the account a signed token
// names (lib/server/unsubscribe.ts). Signed out on purpose: the token is the
// permission, and it can only touch its own account's one switch.
//
// - A mail app's own Unsubscribe button (RFC 8058) posts
//   "List-Unsubscribe=One-Click" here with the token in the address: off.
// - The /unsubscribe page posts JSON { t, on }: off when it opens, and on
//   again from "Turn back on".
//
// GET changes nothing: link scanners open every link in an email, and that
// must never turn anything off. A mail app that opens the List-Unsubscribe
// address in a browser instead of posting to it is sent on to the page, which
// does the turning off. Logs carry codes only.
// =============================================================================

const MAX_BODY_BYTES = 2 * 1024;

const answer = (status: number, body: Record<string, unknown>) => Response.json(body, { status, headers: NO_STORE });

export async function GET(request: Request) {
  // The site's own address: behind Railway's proxy, request.url may not be it.
  const page = new URL("/unsubscribe", process.env.APP_URL?.trim() || request.url);
  const token = new URL(request.url).searchParams.get("t");
  if (token) page.searchParams.set("t", token);
  return Response.redirect(page, 303);
}

export async function POST(request: Request) {
  await connection();
  const fromAddress = new URL(request.url).searchParams.get("t");
  let token: unknown = fromAddress;
  let on = false;

  if (!fromAddress) {
    const body = await readJsonBody(request, MAX_BODY_BYTES);
    if (body.kind !== "ok" || typeof body.value !== "object" || body.value === null) return answer(400, { ok: false, code: "unreadable" });
    const value = body.value as { t?: unknown; on?: unknown };
    token = value.t;
    on = value.on === true;
  }

  const named = readUnsubscribeToken(token);
  if (!named) return answer(404, { ok: false, code: "bad_link" });
  try {
    const saved = await setEmailSwitch(named.ownerId, named.kind, on);
    // An account deleted since the email went: nothing left to turn off.
    if (!saved) return answer(404, { ok: false, code: "bad_link" });
    return answer(200, { ok: true, kind: named.kind, on });
  } catch (error) {
    console.error(`[StatCast] email switch not saved (${(error as { code?: string })?.code ?? "threw"}).`);
    return answer(500, { ok: false, code: "not_saved" });
  }
}
