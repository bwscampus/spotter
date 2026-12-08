import { EVENT_NAMES, type EventName } from "@/lib/analytics/events";
import { query, queryOne, type Queryable } from "../db";
import type { EventEnv } from "./events";

// =============================================================================
// What /admin reads (SPEC, Usage Analytics; Claude's call, Dec 6): the north
// star, the funnel, the accounts, the one-tap answers and today's spend. Only
// ever called from app/(admin)/admin/page.tsx, after it checks the viewer's
// is_admin (read fresh from users on every request): it reads every account
// (TECH_RULES 7's exception).
//
// PRIVACY: codes, counts, dates and the account's own email and name. Never a
// player, a roster, a transcript or anything read from a file.
// =============================================================================

/** A game that ran this long counts as a full game for the north star. */
// TUNING: minutes a game must run to count as "a full game" (Claude's call, Dec 6).
export const FULL_GAME_MINUTES = 20;

export interface NorthStar {
  week: number;
  month: number;
  allTime: number;
}

/** Announcers whose second full game ended in the window: the spec's north-star number. */
export async function northStar(client?: Queryable): Promise<NorthStar> {
  const row = await queryOne<{ week: number; month: number; all_time: number }>(
    `with full_games as (
       select owner_id, ended_at, row_number() over (partition by owner_id order by ended_at) as n
         from called_games
        where status = 'ended' and not booth_guest and started_at is not null and ended_at is not null
          and ended_at - started_at >= make_interval(mins => $1)
     ),
     second as (select owner_id, ended_at from full_games where n = 2)
     select count(*) filter (where ended_at > now() - interval '7 days')::int as week,
            count(*) filter (where ended_at > now() - interval '30 days')::int as month,
            count(*)::int as all_time
       from second`,
    [FULL_GAME_MINUTES],
    client,
  );
  return { week: row?.week ?? 0, month: row?.month ?? 0, allTime: row?.all_time ?? 0 };
}

export interface FunnelStep {
  name: EventName;
  /** Accounts (or, for a visitor's events, visits) that did it in the last 7 days. */
  week: number;
  month: number;
}

/** Each event's count of accounts, or of visits for a visitor's events, in the spec's order. */
export async function funnel(env: EventEnv, client?: Queryable): Promise<FunnelStep[]> {
  const rows = await query<{ name: EventName; week: number; month: number }>(
    `select name,
            count(distinct coalesce(owner_id, session_id)) filter (where at > now() - interval '7 days')::int as week,
            count(distinct coalesce(owner_id, session_id))::int as month
       from app_events
      where env = $1 and at > now() - interval '30 days' and name = any($2)
      group by name`,
    [env, [...EVENT_NAMES]],
    client,
  );
  const byName = new Map(rows.map((row) => [row.name, row]));
  return EVENT_NAMES.map((name) => ({ name, week: byName.get(name)?.week ?? 0, month: byName.get(name)?.month ?? 0 }));
}

export interface AccountRow {
  id: string;
  email: string;
  name: string | null;
  signedUp: string;
  heard: string | null;
  teams: number;
  games: number;
  fullGames: number;
  lastGame: string | null;
  partnerGames: number;
  freeForever: boolean;
  admin: boolean;
}

/** Every account, newest first: the spec's "spreadsheet of your users", for the admin's eyes only. */
export async function accounts(client?: Queryable): Promise<AccountRow[]> {
  return query<AccountRow>(
    `select u.id, u.email, u.name, u.created_at::text as "signedUp", u.how_heard as heard,
            (select count(*)::int from rosters r where r.owner_id = u.id) as teams,
            (select count(*)::int from called_games g where g.owner_id = u.id and g.status <> 'draft' and not g.booth_guest) as games,
            (select count(*)::int from called_games g where g.owner_id = u.id and g.status = 'ended' and not g.booth_guest
               and g.ended_at - g.started_at >= make_interval(mins => $1)) as "fullGames",
            (select max(g.started_at)::text from called_games g where g.owner_id = u.id and not g.booth_guest) as "lastGame",
            (select count(*)::int from called_games g where g.owner_id = u.id and g.booth_guest) as "partnerGames",
            u.free_forever as "freeForever", u.is_admin as admin
       from users u
      order by u.created_at desc
      limit 1000`,
    [FULL_GAME_MINUTES],
    client,
  );
}

export interface FeedbackRow {
  id: string;
  email: string;
  question: "hard" | "upload";
  answer: string;
  at: string;
}

/** The two one-tap questions' answers, newest first. */
export async function feedback(client?: Queryable): Promise<FeedbackRow[]> {
  return query<FeedbackRow>(
    `select f.id::text, u.email, f.question, f.answer, f.created_at::text as at
       from feedback_answers f join users u on u.id = f.owner_id
      order by f.created_at desc
      limit 200`,
    [],
    client,
  );
}

export interface SpendRow {
  route: string;
  calls: number;
  failed: number;
  costUsd: number;
}

/** Today's (UTC) calls and AI spend by route, from the usage ledger. */
export async function spendToday(client?: Queryable): Promise<SpendRow[]> {
  return query<SpendRow>(
    `select route, count(*)::int as calls, count(*) filter (where ok is false)::int as failed,
            coalesce(sum(cost_usd), 0)::float as "costUsd"
       from usage
      where at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'
      group by route
      order by route`,
    [],
    client,
  );
}
