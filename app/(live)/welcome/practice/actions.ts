"use server";

import { headers } from "next/headers";
import type { WelcomeResult } from "@/app/(auth)/welcome/actions";
import { safeNext, signInHref, welcomeHref } from "@/lib/nav";
import { readSession } from "@/lib/server/auth";
import { recordLater } from "@/lib/server/events";
import { finishPractice, welcomeStepOf } from "@/lib/server/onboarding";

/**
 * The practice step's On to your roster and Skip (Jed, Dec 6): marks it done
 * for good and says where to go: screen 3, or `next`, or sign-in when the
 * session has ended. ok: false when it didn't save. Only the count of names
 * that opened is recorded, never what was said (TECH_RULES 4).
 */
export async function finishPracticeStep(next: unknown, skipped: unknown, said: unknown): Promise<WelcomeResult> {
  const goTo = safeNext(typeof next === "string" ? next : null);
  try {
    const user = await readSession(await headers());
    if (!user) return { ok: true, goTo: signInHref(goTo) };
    if (!(await finishPractice(user.id))) return { ok: false };
    const names = typeof said === "number" && Number.isInteger(said) ? Math.max(0, Math.min(3, said)) : 0;
    recordLater(user.id, "onboarding_screen_completed", { screen: "practice", skipped: skipped === true, said: names });
    const step = await welcomeStepOf(user.id);
    return { ok: true, goTo: step ? welcomeHref(goTo, step) : goTo };
  } catch {
    return { ok: false };
  }
}
