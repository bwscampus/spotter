import type { Signup } from "@/lib/email/signupDigest";
import { query, queryOne } from "../db";

// What the daily sign-up email reads and claims (0060). It reads every account created in a window
// (TECH_RULES 7's exception): only the server's own hourly timer calls it, never a request, and it takes
// a time, a name and how they signed up, nothing more.

/** Accounts created from `from` up to `to`, oldest first. The method is signup_completed's, else whether Google is linked. */
export async function signupsBetween(from: Date, to: Date): Promise<Signup[]> {
  return query<Signup>(
    `select u.created_at as at, u.name,
            coalesce(
              (select e.props->>'method' from app_events e where e.owner_id = u.id and e.name = 'signup_completed' order by e.at limit 1),
              case when exists (select 1 from auth_accounts a where a.user_id = u.id and a.provider_id = 'google') then 'google' else 'email' end
            ) as method
       from users u
      where u.created_at >= $1 and u.created_at < $2
      order by u.created_at, u.id`,
    [from, to],
  );
}

/** Takes a day's digest. False when it was sent, or someone else took it less than an hour ago. */
export async function claimDigest(day: string): Promise<boolean> {
  const row = await queryOne(
    `insert into daily_digests (day, kind) values ($1, 'signups')
     on conflict (day, kind) do update set claimed_at = now()
      where daily_digests.sent_at is null and daily_digests.claimed_at < now() - interval '1 hour'
     returning day`,
    [day],
  );
  return row !== null && row !== undefined;
}

export async function markDigestSent(day: string): Promise<void> {
  await query(`update daily_digests set sent_at = now() where day = $1 and kind = 'signups'`, [day]);
}

/** Gives the day back after a failed send, so the next hour tries again. */
export async function releaseDigest(day: string): Promise<void> {
  await query(`delete from daily_digests where day = $1 and kind = 'signups' and sent_at is null`, [day]);
}
