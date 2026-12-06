import { createHmac, timingSafeEqual } from "node:crypto";
import type { EmailKind } from "@/lib/email/gameEmails";

// =============================================================================
// The one-click "Turn off …" link in every game-day email (Jed, Dec 6: one
// click turns off that kind of email). The link carries a signed token, so it
// works without signing in and can't be made up for someone else's account:
//
//   <account id>.<r|c|t>.<signature>
//
// The signature is an HMAC of the first two parts under a key derived from
// BETTER_AUTH_SECRET, so there's no table to keep and no new secret to set.
// It never expires: an email from last season still turns its kind off.
// Server only.
// =============================================================================

const CODES: Record<EmailKind, string> = { reminders: "r", recaps: "c", tips: "t" };
const KINDS = new Map(Object.entries(CODES).map(([kind, code]) => [code, kind as EmailKind]));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** 24 bytes of HMAC-SHA256, base64url. */
const SIGNATURE_LENGTH = 32;

function keyFrom(secret: string): Buffer {
  return createHmac("sha256", secret).update("statcast-unsubscribe-v1").digest();
}

function sign(body: string, secret: string): string {
  return createHmac("sha256", keyFrom(secret)).update(body).digest("base64url").slice(0, SIGNATURE_LENGTH);
}

function secretOrThrow(secret: string | undefined): string {
  const value = secret?.trim();
  if (!value) throw new Error("BETTER_AUTH_SECRET is not set.");
  return value;
}

/** The token for one account and one kind of email. */
export function unsubscribeToken(ownerId: string, kind: EmailKind, secret = process.env.BETTER_AUTH_SECRET): string {
  const body = `${ownerId.toLowerCase()}.${CODES[kind]}`;
  return `${body}.${sign(body, secretOrThrow(secret))}`;
}

/** The account and kind a token names, or null when it's malformed or its signature is wrong. */
export function readUnsubscribeToken(token: unknown, secret = process.env.BETTER_AUTH_SECRET): { ownerId: string; kind: EmailKind } | null {
  if (typeof token !== "string" || token.length > 100) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [ownerId, code, signature] = parts;
  const kind = KINDS.get(code);
  if (!kind || !UUID.test(ownerId) || signature.length !== SIGNATURE_LENGTH) return null;
  // No secret to check against: no link can be read.
  if (!secret?.trim()) return null;
  const expected = Buffer.from(sign(`${ownerId}.${code}`, secret.trim()));
  const given = Buffer.from(signature);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return { ownerId, kind };
}

/** The page the email's link opens: /unsubscribe?t=… on the site's own address. */
export function unsubscribeUrl(appUrl: string, token: string): string {
  const url = new URL("/unsubscribe", appUrl);
  url.searchParams.set("t", token);
  return url.toString();
}

/** Where a mail app's own "Unsubscribe" button posts (RFC 8058): the same token, no page. */
export function oneClickUrl(appUrl: string, token: string): string {
  const url = new URL("/api/unsubscribe", appUrl);
  url.searchParams.set("t", token);
  return url.toString();
}
