"use server";

import { cookies, headers } from "next/headers";
import type { CodeAnswer } from "@/components/founding/CodePanel";
import { visitorFromHeaders } from "@/lib/device";
import { CODE_COOKIE, JOIN_PATH, normalizeCode, type CodeProblem } from "@/lib/founding";
import { safeNext, signInHref } from "@/lib/nav";
import { readSession } from "@/lib/server/auth";
import { recordLater } from "@/lib/server/events";
import { codeCookieOptions, packCode } from "@/lib/server/promoCookie";
import { takeToken } from "@/lib/server/rateLimit";
import { checkCode, foundingOf, redeemCode } from "@/lib/server/repo/promo";

/**
 * A card code typed on /join (Jed, Dec 7). Signed in: it is used now. Signed out: a valid code is
 * saved in a signed cookie and the visitor goes on to sign-in; it is used when the session starts
 * (lib/server/redeemOnSignIn.ts). Max 10 tries per network per hour, valid or not. An undated code
 * answers exactly like a made-up one.
 */
export async function submitCode(input: string, next: string): Promise<CodeAnswer> {
  const requestHeaders = await headers();
  const ip = requestHeaders.get("x-real-ip")?.trim() || "unknown";
  if (!takeToken("joinCodes", ip)) return { ok: false, problem: "limit" };
  try {
    const user = await readSession(requestHeaders).catch(() => null);
    const code = normalizeCode(input);
    const state = code ? await checkCode(code) : "unknown";
    // Only whether it was valid: never what was typed.
    recordLater(user?.id ?? null, "code_entered", { valid: state === "ok" });
    const back = safeNext(next);
    // Their own card, typed again: "already been used" would sound like someone took it.
    if (state === "used" && user && (await foundingOf(user.id)).founding) return { ok: true, used: true, goTo: back };
    if (!code || state !== "ok") return { ok: false, problem: state === "used" ? "used" : "unknown" };
    if (user) {
      const result = await redeemCode(user.id, code);
      if (result === "ok") {
        recordLater(user.id, "code_redeemed");
        return { ok: true, used: true, goTo: back };
      }
      // Already a Founding Announcer (their own card, used on another device): the same good news.
      if (result === "has_code" && (await foundingOf(user.id)).founding) return { ok: true, used: true, goTo: back };
      const problem: CodeProblem = result === "has_code" ? "hasCode" : result === "used" ? "used" : "unknown";
      return { ok: false, problem };
    }
    (await cookies()).set(CODE_COOKIE, packCode(code), codeCookieOptions());
    // A laptop signs in and goes on to where it was going; the cookie uses the code when the session starts.
    // A phone's sign-in ends on "Continue on your laptop" (Send to my laptop), which opens this page there with the code filled in.
    const phone = visitorFromHeaders(requestHeaders).device === "phone";
    return { ok: true, used: false, goTo: signInHref(phone ? `${JOIN_PATH}?c=${encodeURIComponent(code)}&next=${encodeURIComponent(back)}` : back) };
  } catch {
    console.error("join_code_failed");
    return { ok: false, problem: "broken" };
  }
}
