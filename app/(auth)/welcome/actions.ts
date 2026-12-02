"use server";

import { headers } from "next/headers";
import { cleanAboutYou } from "@/lib/onboarding";
import { isInviteNext, safeNext, signInHref, welcomeHref } from "@/lib/nav";
import { readSession } from "@/lib/server/auth";
import { saveAboutYou } from "@/lib/server/onboarding";

export type WelcomeResult = { ok: true; goTo: string } | { ok: false };

/**
 * Welcome's Continue and Not now. Both save what's on screen to the signed-in
 * account (the session's id, never the request's) and say where to go next:
 * Continue goes on to screen 2, Not now (and a booth partner) skips it and
 * goes to `next` (Jed, Dec 2), and a session that has ended goes to sign-in.
 * ok: false when it didn't save.
 */
export async function saveWelcome(answers: unknown, next: unknown, how: unknown): Promise<WelcomeResult> {
  const goTo = safeNext(typeof next === "string" ? next : null);
  const nameOnly = isInviteNext(goTo);
  const skipRest = how !== "continue";
  try {
    const user = await readSession(await headers());
    // Signed out since the page opened: sign in again. Welcome comes back on the way to `next`.
    if (!user) return { ok: true, goTo: signInHref(goTo) };
    const clean = cleanAboutYou(answers);
    if (!clean) return { ok: false };
    if (!(await saveAboutYou(user.id, clean, { nameOnly, skipRest }))) return { ok: false };
    return { ok: true, goTo: nameOnly || skipRest ? goTo : welcomeHref(goTo, "how-heard") };
  } catch {
    // The database couldn't be asked. Nothing about the answers is logged (TECH_RULES 4).
    return { ok: false };
  }
}
