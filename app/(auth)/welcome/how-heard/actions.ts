"use server";

import { headers } from "next/headers";
import { cleanHowHeard } from "@/lib/onboarding";
import { safeNext, signInHref, welcomeHref } from "@/lib/nav";
import { readSession } from "@/lib/server/auth";
import { recordLater } from "@/lib/server/events";
import { saveHowHeard, welcomeStepOf } from "@/lib/server/onboarding";
import type { WelcomeResult } from "../actions";

/**
 * Screen 2's one-tap picks, Continue and Not now. Each saves the answer to the
 * signed-in account (the session's id, never the request's) and says where to
 * go next: `next` (Home until screen 3 exists), or sign-in when the session
 * has ended. ok: false when it didn't save.
 */
export async function saveHowHeardAnswer(answer: unknown, next: unknown): Promise<WelcomeResult> {
  const goTo = safeNext(typeof next === "string" ? next : null);
  try {
    const user = await readSession(await headers());
    if (!user) return { ok: true, goTo: signInHref(goTo) };
    const clean = cleanHowHeard(answer);
    if (!clean) return { ok: false };
    if (!(await saveHowHeard(user.id, clean))) return { ok: false };
    // The code only: never what was typed in the follow-up line (TECH_RULES 4).
    recordLater(user.id, "how_heard_answered", { heard: clean.heard ?? "skipped" });
    recordLater(user.id, "onboarding_screen_completed", { screen: "how_heard" });
    // On to screen 3 unless it's done (an account that already has a team), else `next`.
    const step = await welcomeStepOf(user.id);
    return { ok: true, goTo: step ? welcomeHref(goTo, step) : goTo };
  } catch {
    // The database couldn't be asked. Nothing about the answer is logged (TECH_RULES 4).
    return { ok: false };
  }
}
