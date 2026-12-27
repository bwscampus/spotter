import { appendFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { Resend } from "resend";
import { continueEmail } from "@/lib/email/continueEmail";
import { signInEmail } from "@/lib/email/signInEmail";

// Emails the app sends, through Resend, from EMAIL_FROM (StatCast
// <team@updates.thestatcast.com>, Jed, Dec 1). Server only.
//
// Logs carry no address and no link in production (TECH_RULES rule 4). Without
// RESEND_API_KEY (a laptop, the browser tests) nothing is sent: in development
// the link is printed so you can follow it, and when EMAIL_OUTBOX names a file
// (the browser tests) the link is written there for the test to open.
//
// Game-day emails (sendGameDayEmail, 0053) also carry a Reply-To when
// EMAIL_REPLY_TO is set (Jed, Dec 6: replies reach a real inbox, never his own
// address in the code), the one-click unsubscribe headers mail apps show as
// their own Unsubscribe button (RFC 8058), and an idempotency key, so Resend
// drops a second copy of the same email. The booth-partner invite
// (sendPartnerInvite) goes to an address the host typed, used once.

/** Which email: the sign-in link, or "Continue on your laptop" (after a phone sign-in). */
export type EmailKind = "sign-in" | "continue";

let resend: Resend | null = null;

function client(): Resend | null {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) return null;
  resend ??= new Resend(key);
  return resend;
}

async function send(kind: EmailKind, to: string, url: string): Promise<void> {
  const production = process.env.NODE_ENV === "production";
  const outbox = process.env.EMAIL_OUTBOX?.trim();
  if (outbox && !production) {
    mkdirSync(dirname(outbox), { recursive: true });
    appendFileSync(outbox, `${JSON.stringify({ kind, to, url })}\n`);
  }

  const resendClient = client();
  if (!resendClient) {
    if (production) throw new Error("RESEND_API_KEY is not set.");
    console.info(`[StatCast] ${kind} email not sent (no RESEND_API_KEY). Link: ${url}`);
    return;
  }

  const email = kind === "continue" ? continueEmail(url) : signInEmail(url);
  const { error } = await resendClient.emails.send({ from: process.env.EMAIL_FROM ?? "", to, subject: email.subject, html: email.html, text: email.text });
  if (error) {
    // Resend's error name only: never the address or the link.
    console.error(`[StatCast] ${kind} email refused by Resend (${error.name}).`);
    throw new Error("The email was not sent.");
  }
}

/** Sends the sign-in link email. Throws when Resend refuses, so the person hears the link didn't send. */
export function sendSignInLink(to: string, url: string): Promise<void> {
  return send("sign-in", to, url);
}

/** Sends "Continue on your laptop" with its one-time link (lib/server/laptopHandoff.ts). */
export function sendContinueLink(to: string, url: string): Promise<void> {
  return send("continue", to, url);
}

/** Which game-day email (the email job's own kinds, email_sends.kind). */
export type GameDayKind = "day_before" | "pre_game" | "recap" | "tip" | "season";

export interface GameDaySend {
  kind: GameDayKind;
  to: string;
  email: { subject: string; html: string; text: string };
  /** The "Turn off …" page, and the address mail apps post to for one click. */
  unsubscribe: { page: string; oneClick: string };
  /** The same for every try of the same email: "recap/<owner>/2026-12-11". */
  idempotencyKey: string;
}

/** Sends one game-day email. True when Resend took it (or, off Railway without a key, when it was written to the outbox). */
export async function sendGameDayEmail(message: GameDaySend): Promise<boolean> {
  const production = process.env.NODE_ENV === "production";
  const outbox = process.env.EMAIL_OUTBOX?.trim();
  if (outbox && !production) {
    mkdirSync(dirname(outbox), { recursive: true });
    appendFileSync(outbox, `${JSON.stringify({ kind: message.kind, to: message.to, url: message.unsubscribe.page, subject: message.email.subject })}\n`);
  }

  const resendClient = client();
  if (!resendClient) {
    if (production) return false;
    console.info(`[StatCast] ${message.kind} email not sent (no RESEND_API_KEY).`);
    return true;
  }

  const replyTo = process.env.EMAIL_REPLY_TO?.trim();
  const { error } = await resendClient.emails.send(
    {
      from: process.env.EMAIL_FROM ?? "",
      to: message.to,
      subject: message.email.subject,
      html: message.email.html,
      text: message.email.text,
      ...(replyTo ? { replyTo } : {}),
      headers: { "List-Unsubscribe": `<${message.unsubscribe.oneClick}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    },
    { idempotencyKey: message.idempotencyKey },
  );
  if (error) {
    // Resend's error name only: never the address, the subject or the link.
    console.error(`[StatCast] ${message.kind} email refused by Resend (${error.name}).`);
    return false;
  }
  return true;
}

/**
 * Sends a booth-partner invite (SPEC, Booth Partner Invite; Jed, Dec 6): the
 * email the host saw on the Invite page, to the address they typed. The
 * address is used for this send only: never stored, never logged. True when
 * Resend took it (or, off Railway without a key, when it was written to the outbox).
 */
export async function sendPartnerInvite(to: string, email: { subject: string; html: string; text: string }, joinUrl: string): Promise<boolean> {
  const production = process.env.NODE_ENV === "production";
  const outbox = process.env.EMAIL_OUTBOX?.trim();
  if (outbox && !production) {
    mkdirSync(dirname(outbox), { recursive: true });
    appendFileSync(outbox, `${JSON.stringify({ kind: "invite", to, url: joinUrl, subject: email.subject })}\n`);
  }
  const resendClient = client();
  if (!resendClient) {
    if (production) return false;
    console.info("[StatCast] invite email not sent (no RESEND_API_KEY).");
    return true;
  }
  const replyTo = process.env.EMAIL_REPLY_TO?.trim();
  const { error } = await resendClient.emails.send({
    from: process.env.EMAIL_FROM ?? "",
    to,
    subject: email.subject,
    html: email.html,
    text: email.text,
    ...(replyTo ? { replyTo } : {}),
  });
  if (error) {
    // Resend's error name only: never the address, the subject or the link.
    console.error(`[StatCast] invite email refused by Resend (${error.name}).`);
    return false;
  }
  return true;
}

/**
 * A Contact form message (lib/contact.ts) to StatCast's own inbox (EMAIL_REPLY_TO),
 * with Reply-To set to the sender. Kept nowhere: the outbox line in tests carries the
 * subject only. False when it wasn't sent.
 */
export async function sendContactMessage(inbox: string, email: { subject: string; html: string; text: string; replyTo: string }): Promise<boolean> {
  const production = process.env.NODE_ENV === "production";
  const outbox = process.env.EMAIL_OUTBOX?.trim();
  if (outbox && !production) {
    mkdirSync(dirname(outbox), { recursive: true });
    appendFileSync(outbox, `${JSON.stringify({ kind: "contact", to: inbox, subject: email.subject })}\n`);
  }
  const resendClient = client();
  if (!resendClient) {
    if (production) return false;
    console.info("[StatCast] contact email not sent (no RESEND_API_KEY).");
    return true;
  }
  const { error } = await resendClient.emails.send({
    from: process.env.EMAIL_FROM ?? "",
    to: inbox,
    replyTo: email.replyTo,
    subject: email.subject,
    html: email.html,
    text: email.text,
  });
  if (error) {
    console.error(`[StatCast] contact email refused by Resend (${error.name}).`);
    return false;
  }
  return true;
}

/**
 * The daily "who signed up" email to StatCast's own reader (DAILY_SIGNUPS_TO; lib/server/signupDigest.ts).
 * True when Resend took it (or, off Railway without a key, when it was written to the outbox). The key is
 * one per day, so Resend drops a second copy.
 */
export async function sendSignupDigest(to: string, email: { subject: string; html: string; text: string }, idempotencyKey: string): Promise<boolean> {
  const production = process.env.NODE_ENV === "production";
  const outbox = process.env.EMAIL_OUTBOX?.trim();
  if (outbox && !production) {
    mkdirSync(dirname(outbox), { recursive: true });
    appendFileSync(outbox, `${JSON.stringify({ kind: "signups", to, subject: email.subject })}\n`);
  }
  const resendClient = client();
  if (!resendClient) {
    if (production) return false;
    console.info("[StatCast] signup digest not sent (no RESEND_API_KEY).");
    return true;
  }
  const { error } = await resendClient.emails.send(
    { from: process.env.EMAIL_FROM ?? "", to, subject: email.subject, html: email.html, text: email.text },
    { idempotencyKey },
  );
  // The same key with different words: an earlier try did reach Resend, so today's has gone.
  if (error && error.name !== "invalid_idempotent_request") {
    console.error(`[StatCast] signup digest refused by Resend (${error.name}).`);
    return false;
  }
  return true;
}
