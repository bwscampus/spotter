"use server";

import { headers } from "next/headers";
import { cleanAboutYou } from "@/lib/onboarding";
import { isInviteNext, safeNext, signInHref, welcomeHref } from "@/lib/nav";
import { readSession } from "@/lib/server/auth";
import { recordLater } from "@/lib/server/events";
import { saveAboutYou, welcomeStepOf } from "@/lib/server/onboarding";

export type WelcomeResult = { ok: true; goTo: string } | { ok: false };

/**
 * Welcome's Continue and Not now. Both save what's on screen to the signed-in
 * account (the session's id, never the request's) and say where to go next:
 * Continue goes on to screen 2; Not now skips it and goes on to screen 3 (Jed,
 * Dec 1 and 2); a booth partner goes straight to `next`; and a session that
 * has ended goes to sign-in.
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
    recordLater(user.id, "onboarding_screen_completed", { screen: "about", skipped: skipRest });
    // On to whichever screen is due: screen 2 after Continue, screen 3 after Not now (unless it's done), else `next`.
    const step = await welcomeStepOf(user.id);
    return { ok: true, goTo: step ? welcomeHref(goTo, step) : goTo };
  } catch {
    // The database couldn't be asked. Nothing about the answers is logged (TECH_RULES 4).
    return { ok: false };
  }
}
