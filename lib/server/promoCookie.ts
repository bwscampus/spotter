import { createHmac, timingSafeEqual } from "node:crypto";
import { CODE_COOKIE, CODE_COOKIE_SECONDS } from "@/lib/founding";

// A valid card code waits in a signed cookie while the visitor signs in: HttpOnly, so
// nothing on the page can read it, and signed with BETTER_AUTH_SECRET, so it can't be
// made up. It carries only the code, no account and no address.

const CODE_SHAPE = /^SC-[0-9]{4}$/;

function sign(code: string): string {
  // Production refuses to start without the secret (lib/server/config.ts); a laptop without one gets a fixed stand-in, as Better Auth does.
  const secret = process.env.BETTER_AUTH_SECRET || (process.env.NODE_ENV === "production" ? "" : "statcast-local-card-code-secret");
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not set.");
  return createHmac("sha256", secret).update(`card-code:${code}`).digest("base64url");
}

/** The cookie's value for a code already known to be SC-####. */
export function packCode(code: string): string {
  return `${code}.${sign(code)}`;
}

/** The code inside a cookie value, or null when it is missing, altered or not ours. */
export function unpackCode(value: string | null | undefined): string | null {
  if (!value) return null;
  const dot = value.indexOf(".");
  if (dot < 0) return null;
  const code = value.slice(0, dot);
  if (!CODE_SHAPE.test(code)) return null;
  const given = Buffer.from(value.slice(dot + 1));
  const expected = Buffer.from(sign(code));
  return given.length === expected.length && timingSafeEqual(given, expected) ? code : null;
}

/** The code in a request's Cookie header, or null. */
export function codeFromCookieHeader(header: string | null | undefined): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() === CODE_COOKIE) return unpackCode(decodeURIComponent(part.slice(eq + 1).trim()));
  }
  return null;
}

/** Cookie options: short-lived, same-site, only over https where there is one. */
export function codeCookieOptions() {
  return { httpOnly: true, sameSite: "lax" as const, secure: (process.env.APP_URL ?? "").startsWith("https://"), path: "/", maxAge: CODE_COOKIE_SECONDS };
}
