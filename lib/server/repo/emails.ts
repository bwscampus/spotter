import type { EmailGame } from "@/lib/email/gameEmails";
import { FALLBACK_ZONE, type EmailOwner, type PartnerGame, type ScheduledGame, type TipsAccount } from "@/lib/email/schedule";
import { query, queryOne, type Queryable } from "../db";

// =============================================================================
// The email job's reads and writes (0053; lib/server/emailJob.ts). The one
// place the app reads across accounts: the job runs for nobody in particular,
// every 10 minutes, and finds whose emails are due. It reads only what the
// emails need: start times, switches, the schools' names and the address the
// email goes to. Everything else (the recap) is read owner-first, through the
// owner-scoped repos, once an email is known to be due. DECISIONS, Dec 6.
//
// Scheduled games get all three emails. A game started on the spot, never
// scheduled, gets the recap only (Jed, Dec 6), counted from when it started,
// in the time zone of the game the account last scheduled before it ended,
// or Central. Games that are live are read too: a day's first game decides
// its 90-minute email.
//
// Partner copies (booth_guest) get no email of their own. A booth partner
// gets the 90-minute email for the host's game they joined (partnersAround).
// Only accounts that proved their address (email_verified) and aren't
// switched off (approved) get one.
// =============================================================================

/** A game as the job reads it: what decides whether an email is due, and what the email says. */
export interface JobGame extends ScheduledGame, EmailGame {}

export interface JobOwner extends EmailOwner {
  email: string;
}

/** TUNING: how far either side of now the job looks for games. The day-before email can be 39 hours ahead; the recap, 56 hours after. */
const LOOK_AHEAD_HOURS = 48;
const LOOK_BACK_HOURS = 60;

type GameRow = {
  id: string;
  owner_id: string;
  status: "draft" | "live" | "ended";
  starts_at: Date;
  time_zone: string;
  scheduled_at: Date | null;
  spot: boolean;
  reminders: boolean;
  recap_at: Date | null;
  neutral_site: boolean;
  home: string | null;
  away: string | null;
  email: string;
  reminder_emails: boolean;
  recap_emails: boolean;
};

/** Scheduled, live and called games around now, with their owners' switches and addresses. */
export async function gamesAround(now: Date, client?: Queryable): Promise<{ games: JobGame[]; owners: Map<string, JobOwner> }> {
  const rows = await query<GameRow>(
    // Two reads, so each uses its own index: scheduled games by start time
    // (0053), and games started on the spot by when they started (0003).
    // A spot game's zone is the one of the game the account last scheduled
    // before the spot game ended, so it can't move between runs and send the
    // recap again under another day.
    `with picked as (
       select g.*, false as spot, g.starts_at as at, g.time_zone as zone
         from called_games g
        where not g.booth_guest and g.starts_at is not null
          and g.starts_at between $1::timestamptz - make_interval(hours => $2) and $1::timestamptz + make_interval(hours => $3)
       union all
       select g.*, true as spot, g.started_at as at,
              coalesce((select z.time_zone from called_games z
                         where z.owner_id = g.owner_id and not z.booth_guest and z.starts_at is not null
                           and coalesce(z.scheduled_at, z.created_at) <= g.ended_at
                         order by coalesce(z.scheduled_at, z.created_at) desc limit 1), $4::text) as zone
         from called_games g
        where not g.booth_guest and g.starts_at is null and g.status = 'ended'
          and g.started_at between $1::timestamptz - make_interval(hours => $2) and $1::timestamptz
     )
     select g.id, g.owner_id, g.status, g.at as starts_at, g.zone as time_zone, g.scheduled_at, g.spot, g.reminders, g.recap_at, g.neutral_site,
            coalesce((select r.school from rosters r where r.id = g.home_roster_id and r.owner_id = g.owner_id), g.home_school) as home,
            coalesce((select r.school from rosters r where r.id = g.away_roster_id and r.owner_id = g.owner_id), g.away_school) as away,
            u.email, u.reminder_emails, u.recap_emails
       from picked g
       join users u on u.id = g.owner_id
      where u.email_verified and u.approved
        and (u.reminder_emails or u.recap_emails)`,
    [now, LOOK_BACK_HOURS, LOOK_AHEAD_HOURS, FALLBACK_ZONE],
    client,
  );

  const owners = new Map<string, JobOwner>();
  const games = rows.map((row): JobGame => {
    owners.set(row.owner_id, { email: row.email, reminderEmails: row.reminder_emails, recapEmails: row.recap_emails });
    return {
      id: row.id,
      ownerId: row.owner_id,
      status: row.status,
      startsAt: row.starts_at,
      timeZone: row.time_zone,
      // Every scheduled game has one since 0053; a missing one counts as scheduled long ago.
      scheduledAt: row.scheduled_at ?? new Date(0),
      spot: row.spot,
      reminders: row.reminders,
      recapSaved: row.recap_at !== null,
      neutral: row.neutral_site,
      home: row.home ?? "Home team",
      away: row.away ?? "Away team",
    };
  });
  return { games, owners };
}

type PartnerRow = {
  id: string;
  guest_id: string;
  starts_at: Date;
  time_zone: string;
  joined_at: Date;
  neutral_site: boolean;
  home: string | null;
  away: string | null;
  email: string;
};

/**
 * Booth partners of games starting in the next PRE_GAME window (Jed, Dec 6):
 * their 90-minute email, under their own reminder switch. The host's game,
 * its schools' names and the partner's address only; nothing else of the
 * host's is read.
 */
export async function partnersAround(now: Date, client?: Queryable): Promise<{ games: (PartnerGame & EmailGame)[]; emails: Map<string, string> }> {
  const rows = await query<PartnerRow>(
    `select g.id, m.guest_id, g.starts_at, g.time_zone, m.joined_at, g.neutral_site,
            coalesce((select r.school from rosters r where r.id = g.home_roster_id and r.owner_id = g.owner_id), g.home_school) as home,
            coalesce((select r.school from rosters r where r.id = g.away_roster_id and r.owner_id = g.owner_id), g.away_school) as away,
            u.email
       from called_games g
       join booth_members m on m.host_game_id = g.id and m.host_id = g.owner_id and m.state = 'active'
       join users u on u.id = m.guest_id
      where not g.booth_guest and g.status <> 'ended' and g.starts_at is not null
        and g.starts_at between $1::timestamptz and $1::timestamptz + make_interval(hours => 2)
        and u.reminder_emails and u.email_verified and u.approved`,
    [now],
    client,
  );
  const emails = new Map<string, string>();
  const games = rows.map((row) => {
    emails.set(row.guest_id, row.email);
    return {
      id: row.id,
      partnerId: row.guest_id,
      startsAt: row.starts_at,
      timeZone: row.time_zone,
      joinedAt: row.joined_at,
      neutral: row.neutral_site,
      home: row.home ?? "Home team",
      away: row.away ?? "Away team",
    };
  });
  return { games, emails };
}

type TipsRow = {
  id: string;
  email: string;
  sports: string[];
  time_zone: string | null;
  last_game_at: Date | null;
  next_game_at: Date | null;
  tips_sent: number;
  last_tip_at: Date | null;
  seasons_sent: string[];
};

/** Accounts that could get a tip or a season email: tips on, a game called, an address proved. */
export async function tipsAccounts(now: Date, client?: Queryable): Promise<(TipsAccount & { email: string })[]> {
  const rows = await query<TipsRow>(
    `select u.id, u.email,
            array(select unnest(u.sports) union select r.sport from rosters r where r.owner_id = u.id) as sports,
            (select g.time_zone from called_games g where g.owner_id = u.id and g.time_zone is not null and not g.booth_guest
              order by g.starts_at desc nulls last limit 1) as time_zone,
            (select max(coalesce(g.starts_at, g.started_at)) from called_games g
              where g.owner_id = u.id and not g.booth_guest and coalesce(g.starts_at, g.started_at) <= $1) as last_game_at,
            (select min(g.starts_at) from called_games g
              where g.owner_id = u.id and not g.booth_guest and g.status = 'draft' and g.starts_at > $1) as next_game_at,
            -- Done: sent, or out of tries. A tip still being tried keeps its number, so it's claimed again.
            (select count(*)::int from email_sends s where s.owner_id = u.id and s.kind = 'tip'
              and (s.status = 'sent' or s.attempts >= $2)) as tips_sent,
            (select max(s.created_at) from email_sends s where s.owner_id = u.id and s.kind in ('tip', 'season')
              and (s.status = 'sent' or s.attempts >= $2)) as last_tip_at,
            array(select s.key from email_sends s where s.owner_id = u.id and s.kind = 'season') as seasons_sent
       from users u
      where u.tips_emails and u.email_verified and u.approved
        and exists (select 1 from called_games g where g.owner_id = u.id and g.status = 'ended' and not g.booth_guest)
      order by u.id`,
    [now, MAX_ATTEMPTS],
    client,
  );
  return rows.map((row) => ({
    id: row.id,
    email: row.email,
    tipsEmails: true,
    sports: row.sports,
    timeZone: row.time_zone,
    calledAny: true,
    lastGameAt: row.last_game_at,
    nextGameAt: row.next_game_at,
    tipsSent: row.tips_sent,
    lastTipAt: row.last_tip_at,
    seasonsSent: new Set(row.seasons_sent),
  }));
}

export type SendKind = "day_before" | "pre_game" | "recap" | "tip" | "season";

/** TUNING: a refused email is tried this many times in all, and one stuck "sending" this long is tried again. */
export const MAX_ATTEMPTS = 3;
const STUCK_MINUTES = 30;

/**
 * Claims one email before it's sent, so it's sent once however many runs
 * overlap: true when this run should send it. A refused one is claimed again
 * until MAX_ATTEMPTS; one left "sending" by a crash, after STUCK_MINUTES.
 */
export async function claimSend(ownerId: string, kind: SendKind, key: string, client?: Queryable): Promise<boolean> {
  const row = await queryOne(
    `insert into email_sends as s (owner_id, kind, key) values ($1, $2, $3)
     on conflict (owner_id, kind, key) do update set status = 'sending', attempts = s.attempts + 1, updated_at = now()
       where s.attempts < $4
         and (s.status = 'failed' or (s.status = 'sending' and s.updated_at < now() - make_interval(mins => $5)))
     returning 1 as claimed`,
    [ownerId, kind, key, MAX_ATTEMPTS, STUCK_MINUTES],
    client,
  );
  return row !== null;
}

/** Records how a claimed email went. */
export async function finishSend(ownerId: string, kind: SendKind, key: string, sent: boolean, client?: Queryable): Promise<void> {
  await query(
    "update email_sends set status = $4, updated_at = now() where owner_id = $1 and kind = $2 and key = $3",
    [ownerId, kind, key, sent ? "sent" : "failed"],
    client,
  );
}

/** The one-click "Turn off …" link: turns that kind of email off for the account the token names. */
export async function setEmailSwitch(ownerId: string, kind: "reminders" | "recaps" | "tips", on: boolean, client?: Queryable): Promise<boolean> {
  const column = { reminders: "reminder_emails", recaps: "recap_emails", tips: "tips_emails" }[kind];
  const rows = await query(`update users set ${column} = $2 where id = $1 returning id`, [ownerId, on], client);
  return rows.length > 0;
}
