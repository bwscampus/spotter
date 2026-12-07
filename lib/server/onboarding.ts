import type { WelcomeStep } from "@/lib/nav";
import type { CleanAboutYou, CleanHowHeard } from "@/lib/onboarding";
import { WELCOME_STEP_SQL } from "./auth";
import { getPool, type Queryable } from "./db";

// The onboarding screens' answers (SPEC, User Onboarding). Written only to the
// signed-in account: the id is the session's, never the request's (TECH_RULES 7).

/**
 * Screen 1: saves the answers and marks the screen done, for good (Jed, Dec 2:
 * Not now skips it for good and still keeps what was picked). A null name
 * keeps the one we have. `nameOnly` (a booth partner) touches only the name.
 * `skipRest` marks screen 2 done too: Not now on screen 1 skips it (Jed, Dec
 * 2), but not screen 3 (Jed, Dec 1). A booth partner sees neither 2 nor 3
 * (SPEC: only their name). Returns whether the account was found.
 */
export async function saveAboutYou(
  userId: string,
  answers: CleanAboutYou,
  { nameOnly, skipRest }: { nameOnly: boolean; skipRest: boolean },
  client: Queryable = getPool(),
): Promise<boolean> {
  const { rowCount } = await client.query(
    `update users
        set name = coalesce($2, name),
            sports = case when $6 then sports else $3 end,
            other_sports = case when $6 then other_sports else $4 end,
            announcer_roles = case when $6 then announcer_roles else $5 end,
            onboarded_at = coalesce(onboarded_at, now()),
            how_heard_at = case when $7 then coalesce(how_heard_at, now()) else how_heard_at end,
            first_roster_at = case when $6 then coalesce(first_roster_at, now()) else first_roster_at end,
            updated_at = now()
      where id = $1`,
    [userId, answers.name, answers.sports, answers.otherSports, answers.roles, nameOnly, skipRest || nameOnly],
  );
  return rowCount === 1;
}

/**
 * Screen 2: saves how they heard about us and marks it done, for good. With
 * no pick (Not now before tapping anything) an earlier answer stays, so a
 * second tab's Not now can't wipe the first tab's answer. Returns whether the
 * account was found.
 */
export async function saveHowHeard(userId: string, answer: CleanHowHeard, client: Queryable = getPool()): Promise<boolean> {
  const { rowCount } = await client.query(
    `update users
        set how_heard = coalesce($2, how_heard),
            how_heard_which = case when $2::text is null then how_heard_which else $3 end,
            how_heard_at = coalesce(how_heard_at, now()),
            updated_at = now()
      where id = $1`,
    [userId, answer.heard, answer.which],
  );
  return rowCount === 1;
}

/** Screen 3's Not now: marks it done for good without a team. Returns whether the account was found. */
export async function skipFirstRoster(userId: string, client: Queryable = getPool()): Promise<boolean> {
  const { rowCount } = await client.query("update users set first_roster_at = coalesce(first_roster_at, now()), updated_at = now() where id = $1", [userId]);
  return rowCount === 1;
}

/** The practice step's On to your roster, or its Skip: done for good. Returns whether the account was found. */
export async function finishPractice(userId: string, client: Queryable = getPool()): Promise<boolean> {
  const { rowCount } = await client.query("update users set practice_at = coalesce(practice_at, now()), updated_at = now() where id = $1", [userId]);
  return rowCount === 1;
}

/** The onboarding screen this account still has to see, or null once it's past all three. */
export async function welcomeStepOf(userId: string, client: Queryable = getPool()): Promise<WelcomeStep | null> {
  const { rows } = await client.query<{ step: WelcomeStep | null }>(`select ${WELCOME_STEP_SQL} as step from users where id = $1`, [userId]);
  return rows[0]?.step ?? null;
}
