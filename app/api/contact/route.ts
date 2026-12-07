import { connection } from "next/server";
import { contactEmail, readContact } from "@/lib/contact";
import { contactAddress } from "@/lib/site";
import { sendContactMessage } from "@/lib/server/email";
import { takeToken, tooManyRequests } from "@/lib/server/rateLimit";
import { NO_STORE, clientIp, forbidden, isSameOrigin } from "@/lib/server/request";
import { readJsonBody } from "@/lib/usage/body";

// =============================================================================
// The Contact form (Claude's call, Dec 6). Anyone may send one, signed in or
// not, so it's same-origin only, small, and 5 an hour per network. The message
// is emailed to StatCast's inbox and kept nowhere else. Logs carry a code only,
// never an address or a word of the message (TECH_RULES 4).
// =============================================================================

const MAX_BODY_BYTES = 16 * 1024;
const fail = (status: number, code: string, error: string, extra: object = {}) =>
  Response.json({ ok: false, code, error, ...extra }, { status, headers: NO_STORE });

export async function POST(request: Request) {
  await connection();
  if (!isSameOrigin(request)) return forbidden();
  if (!takeToken("contact", clientIp(request))) return tooManyRequests("That's a lot of messages in an hour. Try again later.");
  const body = await readJsonBody(request, MAX_BODY_BYTES);
  if (body.kind !== "ok") return fail(400, "unreadable", "That message didn't come through. Try again.");

  // A box people can't see that a script fills in: answer as if it went, and send nothing.
  const website = (body.value as { website?: unknown } | null)?.website;
  if (typeof website === "string" && website.length > 0) return Response.json({ ok: true }, { headers: NO_STORE });

  const read = readContact(body.value);
  if (!read.ok) return fail(400, "bad_fields", "Some of the form needs fixing.", { fields: read.fields });
  const inbox = contactAddress();
  if (!inbox) {
    console.error("[StatCast] Contact refused: EMAIL_REPLY_TO is not set.");
    return fail(503, "not_set_up", "Messages can't be sent right now. Try again later.");
  }
  if (!(await sendContactMessage(inbox, contactEmail(read.message)))) return fail(502, "not_sent", "That didn't send. Try again in a moment.");
  return Response.json({ ok: true }, { headers: NO_STORE });
}
