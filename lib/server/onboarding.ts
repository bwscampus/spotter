import type { CleanAboutYou } from "@/lib/onboarding";
import { getPool, type Queryable } from "./db";

// Onboarding screen 1's answers (SPEC, User Onboarding). Written only to the
// signed-in account: the id is the session's, never the request's (TECH_RULES 7).

/**
 * Saves the answers and marks the screen done, for good (Jed, Dec 2: Not now
 * skips it for good and still keeps what was picked). A null name keeps the
 * one we have. `nameOnly` (a booth partner) touches only the name. Returns
 * whether the account was found.
 */
export async function saveAboutYou(userId: string, answers: CleanAboutYou, nameOnly: boolean, client: Queryable = getPool()): Promise<boolean> {
  const { rowCount } = nameOnly
    ? await client.query("update users set name = coalesce($2, name), onboarded_at = coalesce(onboarded_at, now()), updated_at = now() where id = $1", [
        userId,
        answers.name,
      ])
    : await client.query(
        `update users
            set name = coalesce($2, name),
                sports = $3,
                other_sports = $4,
                announcer_roles = $5,
                onboarded_at = coalesce(onboarded_at, now()),
                updated_at = now()
          where id = $1`,
        [userId, answers.name, answers.sports, answers.otherSports, answers.roles],
      );
  return rowCount === 1;
}
