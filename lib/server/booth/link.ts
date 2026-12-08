import { createHash, createHmac } from "node:crypto";

// =============================================================================
// A game's booth-partner link (SPEC, Booth Partner Invite; 0054):
//
//   https://<site>/join/<token>
//
// The token is an HMAC of the game's id and its link version, under a key
// derived from BETTER_AUTH_SECRET. Nothing in it names the game, so it can't
// be guessed or made for another game, and the Invite page can show it again
// on any laptop without it being stored: booth_invites keeps only its SHA-256
// (token_hash) for the lookup. "Make a new link" moves the version on, and
// the old token no longer matches anything. Server only.
// =============================================================================

/** 32 base64url characters: 24 bytes of HMAC-SHA256. */
export const LINK_TOKEN_LENGTH = 32;
const TOKEN = /^[A-Za-z0-9_-]{32}$/;

function secretOrThrow(secret: string | undefined): string {
  const value = secret?.trim();
  if (!value) throw new Error("BETTER_AUTH_SECRET is not set.");
  return value;
}

/** The link token for one game at one version. */
export function linkToken(gameId: string, version: number, secret = process.env.BETTER_AUTH_SECRET): string {
  const key = createHmac("sha256", secretOrThrow(secret)).update("statcast-booth-link-v1").digest();
  return createHmac("sha256", key).update(`${gameId.toLowerCase()}:${version}`).digest("base64url").slice(0, LINK_TOKEN_LENGTH);
}

/** What booth_invites.token_hash holds for a token. */
export const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

/** Whether a string from an address could be a link token at all (before any lookup). */
export const isLinkToken = (value: unknown): value is string => typeof value === "string" && TOKEN.test(value);

/** The address the partner opens. */
export function joinUrl(appUrl: string, token: string): string {
  return new URL(`/join/${token}`, appUrl).toString();
}

/** The site's own address: APP_URL (required on Railway), else the request's own host on a laptop. */
export function siteOrigin(requestHeaders: Headers): string {
  const configured = process.env.APP_URL?.trim();
  if (configured) return configured;
  const host = requestHeaders.get("host") ?? "localhost:3000";
  const proto = requestHeaders.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}
