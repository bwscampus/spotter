// =============================================================================
// Plans (SPEC, Free vs. Pay-Per-Game vs. Pro; Backend and Payments). Nothing is
// charged in version 1: CHARGING is false, so every start is allowed. The
// rules are written now, and tested, so switching payments on later is one
// line and a Stripe webhook. The check runs when a game starts, never during
// it.
//
// The spec's numbers are still open ("confirm these numbers"): the first two
// full games free, then a game pass each, or Pro with 12 a month then a pass
// each. The first 12 accounts are free forever.
// =============================================================================

/** Off until Jed switches payments on. */
export const CHARGING = false;

// TUNING: the spec's numbers, to confirm before CHARGING goes on.
export const FREE_GAMES = 2;
export const PRO_GAMES_A_MONTH = 12;

export type Plan = "free" | "pro";

export interface PlanState {
  plan: Plan;
  freeForever: boolean;
  /** Game passes left. */
  passes: number;
  /** Games of their own the account has started, ever. */
  gamesStarted: number;
  /** Games started since the start of this billing month. */
  gamesThisMonth: number;
}

export type StartDecision = { ok: true; uses: "free" | "free_forever" | "pro" | "pass" | "not_charging" } | { ok: false; reason: "needs_pass" };

/** Whether this account may start one more game, and what that start uses. */
export function canStart(state: PlanState, charging = CHARGING): StartDecision {
  if (!charging) return { ok: true, uses: "not_charging" };
  if (state.freeForever) return { ok: true, uses: "free_forever" };
  if (state.gamesStarted < FREE_GAMES) return { ok: true, uses: "free" };
  if (state.plan === "pro" && state.gamesThisMonth < PRO_GAMES_A_MONTH) return { ok: true, uses: "pro" };
  if (state.passes > 0) return { ok: true, uses: "pass" };
  return { ok: false, reason: "needs_pass" };
}

/** Pro and free-forever accounts may leave StatCast's line off a printout (SPEC: "which Pro can remove"). */
export function mayHideFooter(state: Pick<PlanState, "plan" | "freeForever">): boolean {
  return state.plan === "pro" || state.freeForever;
}
