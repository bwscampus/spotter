import { appendFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { Resend } from "resend";
import { signInEmail } from "@/lib/email/signInEmail";

// Emails the app sends, through Resend, from EMAIL_FROM (StatCast
// <team@updates.thestatcast.com>, Jed, Dec 1). Server only.
//
// Logs carry no address and no link in production (TECH_RULES rule 4). Without
// RESEND_API_KEY (a laptop, the browser tests) nothing is sent: in development
// the link is printed so you can sign in, and when EMAIL_OUTBOX names a file
// (the browser tests) the link is written there for the test to open.

let resend: Resend | null = null;

function client(): Resend | null {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) return null;
  resend ??= new Resend(key);
  return resend;
}

/** Sends the sign-in link email. Throws when Resend refuses, so the person hears the link didn't send. */
export async function sendSignInLink(to: string, url: string): Promise<void> {
  const production = process.env.NODE_ENV === "production";
  const outbox = process.env.EMAIL_OUTBOX?.trim();
  if (outbox && !production) {
    mkdirSync(dirname(outbox), { recursive: true });
    appendFileSync(outbox, `${JSON.stringify({ to, url })}\n`);
  }

  const resendClient = client();
  if (!resendClient) {
    if (production) throw new Error("RESEND_API_KEY is not set.");
    console.info(`[StatCast] Sign-in email not sent (no RESEND_API_KEY). Link: ${url}`);
    return;
  }

  const email = signInEmail(url);
  const { error } = await resendClient.emails.send({
    from: process.env.EMAIL_FROM ?? "",
    to,
    subject: email.subject,
    html: email.html,
    text: email.text,
  });
  if (error) {
    // Resend's error name only: never the address or the link.
    console.error(`[StatCast] Sign-in email refused by Resend (${error.name}).`);
    throw new Error("The sign-in email was not sent.");
  }
}
