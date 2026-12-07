"use server";

import { headers } from "next/headers";
import { safeNext, signInHref, welcomeHref } from "@/lib/nav";
import { readSession } from "@/lib/server/auth";
import { recordLater } from "@/lib/server/events";
import { skipFirstRoster, welcomeStepOf } from "@/lib/server/onboarding";
import type { WelcomeResult } from "../actions";

/**
 * Screen 3's Not now: marks it done for good without a team (Jed, Dec 1) and
 * says where to go: `next`, or sign-in when the session has ended. ok: false
 * when it didn't save. Making the team marks it done too (lib/server/firstTeam.ts).
 */
export async function skipRosterStep(next: unknown): Promise<WelcomeResult> {
  const goTo = safeNext(typeof next === "string" ? next : null);
  try {
    const user = await readSession(await headers());
    if (!user) return { ok: true, goTo: signInHref(goTo) };
    if (!(await skipFirstRoster(user.id))) return { ok: false };
    recordLater(user.id, "onboarding_screen_completed", { screen: "roster", skipped: true });
    const step = await welcomeStepOf(user.id);
    return { ok: true, goTo: step ? welcomeHref(goTo, step) : goTo };
  } catch {
    return { ok: false };
  }
}
