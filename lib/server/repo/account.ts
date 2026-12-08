import type { Activity } from "@/lib/activity";
import type { DisplayMode } from "@/lib/displayMode";
import type { CleanAboutYou, RoleCode, SportCode } from "@/lib/onboarding";
import { CHARGING, canStart, mayHideFooter, type Plan, type StartDecision } from "@/lib/plans";
import { query, queryOne, type Queryable } from "../db";
import { homeData } from "./home";

// =============================================================================
// The profile window (SPEC, Top-Right Corner Profile; Jed, Dec 2): the
// signed-in account's name, sports, roles, display mode and email switches,
// and its activity. Only ever the session's own account (TECH_RULES 7).
// =============================================================================

export interface Account {
  name: string;
  email: string;
  sports: SportCode[];
  otherSports: string[];
  roles: RoleCode[];
  mode: DisplayMode;
  reminderEmails: boolean;
  recapEmails: boolean;
  /** "Tips and season news" (0053). */
  tipsEmails: boolean;
  activity: Activity;
  /** Free forever: one of the first 12 accounts (0055). */
  freeForever: boolean;
  founding: boolean;
  /** What Delete my account takes with it. */
  teams: number;
  games: number;
}

type Row = {
  name: string | null;
  email: string;
  sports: SportCode[];
  other_sports: string[];
  announcer_roles: RoleCode[];
  display_mode: DisplayMode;
  reminder_emails: boolean;
  recap_emails: boolean;
  tips_emails: boolean;
  free_forever: boolean;
  founding_announcer: boolean;
  teams: number;
  games: number;
};

export async function getAccount(userId: string, now: number, client?: Queryable): Promise<Account | null> {
  const row = await queryOne<Row>(
    `select name, email, sports, other_sports, announcer_roles, display_mode, reminder_emails, recap_emails, tips_emails, free_forever, founding_announcer,
            (select count(*)::int from rosters r where r.owner_id = users.id) as teams,
            (select count(*)::int from called_games g where g.owner_id = users.id and not g.booth_guest) as games
       from users where id = $1`,
    [userId],
    client,
  );
  if (!row) return null;
  const { activity } = await homeData(userId, now, client);
  return {
    name: row.name ?? "",
    email: row.email,
    sports: row.sports,
    otherSports: row.other_sports,
    roles: row.announcer_roles,
    mode: row.display_mode,
    reminderEmails: row.reminder_emails,
    recapEmails: row.recap_emails,
    tipsEmails: row.tips_emails,
    activity,
    freeForever: row.free_forever,
    founding: row.founding_announcer,
    teams: row.teams,
    games: row.games,
  };
}

/** The settings the header and Games need on every page: the saved mode and whether reminder emails are on. */
export async function accountSettings(userId: string, client?: Queryable): Promise<{ mode: DisplayMode; reminderEmails: boolean } | null> {
  const row = await queryOne<{ display_mode: DisplayMode; reminder_emails: boolean }>(
    "select display_mode, reminder_emails from users where id = $1",
    [userId],
    client,
  );
  return row ? { mode: row.display_mode, reminderEmails: row.reminder_emails } : null;
}

export interface AccountPatch {
  aboutYou?: CleanAboutYou;
  mode?: DisplayMode;
  reminderEmails?: boolean;
  recapEmails?: boolean;
  tipsEmails?: boolean;
}

/** Saves what changed. A null name in aboutYou keeps the name. False when the account is gone. */
export async function updateAccount(userId: string, patch: AccountPatch, client?: Queryable): Promise<boolean> {
  const a = patch.aboutYou;
  const rows = await query(
    `update users set
        name = case when $2 then coalesce($3, name) else name end,
        sports = case when $2 then $4 else sports end,
        other_sports = case when $2 then $5 else other_sports end,
        announcer_roles = case when $2 then $6 else announcer_roles end,
        display_mode = coalesce($7, display_mode),
        reminder_emails = coalesce($8, reminder_emails),
        recap_emails = coalesce($9, recap_emails),
        tips_emails = coalesce($10, tips_emails),
        updated_at = now()
      where id = $1
      returning id`,
    [
      userId,
      a !== undefined,
      a?.name ?? null,
      a?.sports ?? [],
      a?.otherSports ?? [],
      a?.roles ?? [],
      patch.mode ?? null,
      patch.reminderEmails ?? null,
      patch.recapEmails ?? null,
      patch.tipsEmails ?? null,
    ],
    client,
  );
  return rows.length === 1;
}

/**
 * Delete my account (SPEC, Profile; Claude's call, Dec 6): the account and everything kept
 * with it, at once, through 0011's delete_my_account. Every table with an owner cascades
 * from users, so teams, players, games, counts, answers, usage events and sign-ins go too.
 */
export async function deleteAccount(userId: string, client?: Queryable): Promise<void> {
  await query("select public.delete_my_account($1)", [userId], client);
}

/**
 * The plan check Start game runs (SPEC: "The plan check runs when a game starts, never
 * during it"). While CHARGING is off it asks the database nothing and says yes.
 */
export async function mayStartGame(userId: string, client?: Queryable): Promise<StartDecision> {
  if (!CHARGING) return canStart({ plan: "free", freeForever: false, passes: 0, gamesStarted: 0, gamesThisMonth: 0 });
  const row = await queryOne<{ plan: Plan; free_forever: boolean; game_passes: number; started: number; this_month: number }>(
    `select u.plan, u.free_forever, u.game_passes,
            (select count(*)::int from called_games g where g.owner_id = u.id and g.status <> 'draft' and not g.booth_guest) as started,
            (select count(*)::int from called_games g where g.owner_id = u.id and g.status <> 'draft' and not g.booth_guest
               and g.started_at >= date_trunc('month', now())) as this_month
       from users u where u.id = $1`,
    [userId],
    client,
  );
  if (!row) return { ok: false, reason: "needs_pass" };
  return canStart({ plan: row.plan, freeForever: row.free_forever, passes: row.game_passes, gamesStarted: row.started, gamesThisMonth: row.this_month });
}

/** Whether the account may leave StatCast's line off its printouts (Pro, or free forever). */
export async function footerOptional(userId: string, client?: Queryable): Promise<boolean> {
  const row = await queryOne<{ plan: Plan; free_forever: boolean }>("select plan, free_forever from users where id = $1", [userId], client);
  return row ? mayHideFooter({ plan: row.plan, freeForever: row.free_forever }) : false;
}
