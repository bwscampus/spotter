import { query, queryOne, withTransaction, type Queryable } from "../db";

// =============================================================================
// Founding Announcer card codes (Jed, Dec 7). promo_codes is the one table here
// that isn't an owner's own data: a card belongs to no account until it's used,
// so these reads are scoped by the code, not by an owner (docs/DECISIONS.md).
// The database holds the rules too (0058): a code is used once, only after it has
// a dropped_on date, and the benefit flags turn on only for an account holding one.
// =============================================================================

export type RedeemResult = "ok" | "unknown" | "used" | "has_code";

/**
 * THE BENEFIT: what a card code gives. One place to change it later (Jed, Dec 7).
 * It is separate from the "free forever to the first 12" rule, which the database
 * counts at onboarding and skips for an account that is already free forever, so a
 * card code never uses up one of those places. A new field set here also needs
 * 0058's guard_user_plan to allow it for an account holding a redeemed code.
 */
export async function grantFoundingBenefit(client: Queryable, userId: string): Promise<void> {
  await query(`update users set founding_announcer = true, free_forever = true where id = $1`, [userId], client);
}

/**
 * Whether a code can be used: "ok", "used", or "unknown". A code that was never
 * printed and one that has no dropped_on date yet are both "unknown", so nobody can
 * tell a card that exists but wasn't left anywhere from a made-up one.
 */
export async function checkCode(code: string, client?: Queryable): Promise<"ok" | "unknown" | "used"> {
  const row = await queryOne<{ dropped_on: string | null; redeemed_at: Date | null }>(
    `select dropped_on, redeemed_at from promo_codes where code = $1`,
    [code],
    client,
  );
  if (!row || row.dropped_on === null) return "unknown";
  return row.redeemed_at ? "used" : "ok";
}

/**
 * Uses a code for an account, in one transaction. The single UPDATE only matches an unused,
 * dropped code, so two people redeeming at the same moment can't both win: the second waits
 * for the first's row lock, then finds it used. One code per account (promo_codes.redeemed_by
 * is unique).
 */
export async function redeemCode(userId: string, code: string): Promise<RedeemResult> {
  try {
    return await withTransaction(async (client) => {
      const mine = await queryOne(`select 1 as one from promo_codes where redeemed_by = $1`, [userId], client);
      if (mine) return "has_code" as const;
      const won = await queryOne(
        `update promo_codes set redeemed_by = $1, redeemed_at = now()
          where code = $2 and redeemed_at is null and dropped_on is not null
          returning code`,
        [userId, code],
        client,
      );
      if (!won) return await checkCode(code, client).then((state) => (state === "ok" ? ("used" as const) : state));
      await grantFoundingBenefit(client, userId);
      return "ok" as const;
    });
  } catch (err) {
    // The same account redeeming two codes at once: the unique index lets one through.
    if ((err as { code?: string }).code === "23505") return "has_code";
    throw err;
  }
}

/** Whether the account is a Founding Announcer, and when it used its card. */
export async function foundingOf(userId: string): Promise<{ founding: boolean; redeemedAt: Date | null }> {
  const row = await queryOne<{ founding: boolean; redeemed_at: Date | null }>(
    `select u.founding_announcer as founding, (select p.redeemed_at from promo_codes p where p.redeemed_by = u.id) as redeemed_at from users u where u.id = $1`,
    [userId],
  );
  return { founding: row?.founding ?? false, redeemedAt: row?.redeemed_at ?? null };
}

// --- /admin/codes ------------------------------------------------------------

export type CodeRow = { code: string; venue: string | null; droppedOn: string | null; redeemedAt: string | null; email: string | null };

/** Every card, with the email of whoever used it. Only /admin/codes calls this, and only for an admin (lib/server/adminEmails.ts). */
export async function listCodes(): Promise<CodeRow[]> {
  return query<CodeRow>(
    `select p.code, p.venue, p.dropped_on as "droppedOn", p.redeemed_at as "redeemedAt", u.email
       from promo_codes p left join users u on u.id = p.redeemed_by
      order by p.code`,
  );
}

export type CodeField = "venue" | "droppedOn";

/** Saves one cell. Returns false for a code that doesn't exist. The value was checked by lib/founding's callers. */
export async function saveCodeField(code: string, field: CodeField, value: string | null): Promise<boolean> {
  const column = field === "venue" ? "venue" : "dropped_on";
  const rows = await query(`update promo_codes set ${column} = $2 where code = $1 returning code`, [code, value]);
  return rows.length > 0;
}
