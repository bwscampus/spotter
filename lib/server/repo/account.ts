import type { Activity } from "@/lib/activity";
import type { DisplayMode } from "@/lib/displayMode";
import type { CleanAboutYou, RoleCode, SportCode } from "@/lib/onboarding";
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
};

export async function getAccount(userId: string, now: number, client?: Queryable): Promise<Account | null> {
  const row = await queryOne<Row>(
    "select name, email, sports, other_sports, announcer_roles, display_mode, reminder_emails, recap_emails, tips_emails from users where id = $1",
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
