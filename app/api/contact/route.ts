import { contactEmail, readContact } from "@/lib/site/contact";
import { sendEmail } from "@/lib/server/email";
import { takeToken, tooManyRequests } from "@/lib/server/rateLimit";
import { clientIp, forbidden, isSameOrigin } from "@/lib/server/request";
import { failure, json, readJson } from "@/lib/server/route";
import { CONTACT_EMAIL } from "@/lib/ui/site";

// The website's contact form (build phase 3). Anyone may send one, signed in
// or not, so it is same-origin only, small, and limited per network.
//
// The message is emailed to us through Resend and kept nowhere else: no table,
// no log. Log lines carry a code only, never the address or a word of the
// message (Production Standard API-8).

const MAX_BODY_BYTES = 16 * 1024;

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return forbidden();
  if (!takeToken("contactIp", clientIp(request))) return tooManyRequests();
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return failure(413, "payload_too_large", "That message is too long.");
  const read = await readJson(request, MAX_BODY_BYTES);
  if (!read.ok) return read.response;

  // A box people can't see and a script fills in. Answer as if it went, and send nothing.
  if (typeof (read.body as { website?: unknown } | null)?.website === "string" && (read.body as { website: string }).website.length > 0) {
    return json({ ok: true });
  }

  const contact = readContact(read.body);
  if (!contact.ok) return json({ code: "bad_fields", error: "Some of the form needs fixing.", fields: contact.fields }, 400);

  const sent = await sendEmail(contactEmail(CONTACT_EMAIL, contact.message));
  // On a laptop with no email provider nothing is sent, and the form still says so plainly in the server log.
  const laptop = !sent.sent && sent.code === "no_provider" && process.env.NODE_ENV !== "production";
  if (!sent.sent && !laptop) return failure(502, "not_sent", "That didn't send. Email us instead.");
  return json({ ok: true });
}
