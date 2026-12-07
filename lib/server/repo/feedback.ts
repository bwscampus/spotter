import { isUuid } from "@/lib/analytics/events";
import { query, type Queryable } from "../db";

// =============================================================================
// The two one-tap questions (SPEC, Usage Analytics): "What were you trying to
// do that was hard?" after a game, and "What were you trying to upload?" after
// a failed upload. Optional, the announcer's own words, 280 characters at most,
// and only ever about the account's own game (TECH_RULES 7). Read on /admin.
// =============================================================================

export type FeedbackQuestion = "hard" | "upload";
export const FEEDBACK_MAX = 280;

/** The answer as kept, or null when there's nothing to keep. */
export function cleanAnswer(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim().slice(0, FEEDBACK_MAX);
  return text.length > 0 ? text : null;
}

/** True when kept. A game that isn't the owner's keeps nothing. */
export async function saveFeedback(ownerId: string, question: FeedbackQuestion, answer: string, gameId: string | null, client?: Queryable): Promise<boolean> {
  if (gameId !== null && !isUuid(gameId)) return false;
  const rows = await query(
    `insert into feedback_answers (owner_id, question, game_id, answer)
     select $1, $2, $3::uuid, $4
      where $3::uuid is null or exists (select 1 from called_games g where g.owner_id = $1 and g.id = $3::uuid)
     returning id`,
    [ownerId, question, gameId, answer],
    client,
  );
  return rows.length > 0;
}
