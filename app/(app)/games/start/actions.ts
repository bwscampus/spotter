"use server";

import { headers } from "next/headers";
import { signInHref } from "@/lib/nav";
import { readSession } from "@/lib/server/auth";
import { SWITCHED_OFF_NOTE } from "@/lib/usage/limits";
import { recordGameStartedLater, recordLater } from "@/lib/server/events";
import { mayStartGame } from "@/lib/server/repo/account";
import { saveStartChoices, startNewGame, startScheduledGame } from "@/lib/server/repo/games";
import { cleanStartRequest, liveHref, recapHref, START_ERRORS, testBoardHref, type StartResult } from "@/lib/startGame";

/**
 * Start game (Phase 5, Jed, Dec 3): makes the game live and says where to go,
 * the live screen. A scheduled game before its day opens its test board
 * instead (Jed, Dec 6); one already live reopens; one already over shows its
 * post-game page. Logs carry codes only (TECH_RULES 4).
 */
export async function startGame(input: unknown, back: string): Promise<StartResult> {
  const request = cleanStartRequest(input);
  if (!request) return { ok: false, message: START_ERRORS.not_found };
  try {
    const user = await readSession(await headers());
    if (!user) return { ok: true, goTo: signInHref(back) };
    if (!user.approved) return { ok: false, message: SWITCHED_OFF_NOTE };
    // The plan check (SPEC: when a game starts, never during it). Always yes while nothing is charged (lib/plans.ts).
    // BEFORE CHARGING GOES ON: check only when a draft actually goes live. As written it would also refuse reopening a
    // game that's already live, and a test board before game day (always free) (code review, Dec 6; LAUNCH_CHECKLIST).
    if (!(await mayStartGame(user.id)).ok) return { ok: false, message: START_ERRORS.needs_pass };
    if ("game" in request) {
      // From Create Game changing a scheduled game: its picks and storylines as they are on the page.
      await saveStartChoices(user.id, request.game, "draft", request);
      const started = await startScheduledGame(user.id, request.game);
      if (!started) return { ok: false, message: START_ERRORS.not_found };
      if (started.outcome === "team_gone") return { ok: false, message: START_ERRORS.team_gone };
      if (started.outcome === "live") recordGameStartedLater(user.id, started.id, "scheduled");
      const goTo = started.outcome === "live" ? liveHref : started.outcome === "before_day" ? testBoardHref : recapHref;
      return { ok: true, goTo: goTo(started.id) };
    }
    const made = await startNewGame(user.id, request);
    if (made) {
      recordLater(user.id, "game_created", {}, made.id);
      recordGameStartedLater(user.id, made.id, "spot");
    }
    return made ? { ok: true, goTo: liveHref(made.id) } : { ok: false, message: START_ERRORS.not_found };
  } catch {
    console.error("start_game_failed");
    return { ok: false, message: START_ERRORS.unreadable };
  }
}
