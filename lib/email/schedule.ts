import { SEASON_NOTICE_DAYS, SEASON_STARTS, TIPS, type SeasonStart } from "./offSeason";

// =============================================================================
// When each email is due (SPEC, Emails; Jed, Dec 6). Plain functions over the
// games and accounts the job reads (lib/server/emailJob.ts), so every rule is
// tested with a fixed clock:
//
// - The day before, at 9 AM in the games' time zone, for the scheduled games
//   of that day with reminders on. A game scheduled after 9 AM the day before
//   isn't in it.
// - About 90 minutes before the day's first game, for the games scheduled at
//   least 90 minutes before they start.
// - The recap, at 8 AM the next morning, for the day's games that were called
//   and ended with a recap saved.
// - Between seasons: a tip a month at most, in order, and a season email two
//   weeks before a sport's usual start.
//
// Games on the same day share one email (Jed: "Combine by day"). Every email
// has a key, so the job sends each one once (email_sends, 0053).
// =============================================================================

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** TUNING (Jed, Dec 6): when each email goes, in the game's time zone. */
export const DAY_BEFORE_HOUR = 9;
export const PRE_GAME_MINUTES = 90;
export const RECAP_HOUR = 8;
/** A recap the job couldn't send within a day of 8 AM is no longer "the morning after": it isn't sent. */
export const RECAP_LATE_HOURS = 24;
/** Tips and season emails go in the daytime, 10 AM to 6 PM where the announcer is. */
export const OFF_SEASON_HOURS = { from: 10, to: 18 } as const;
/** Off-season: no game in the 30 days before or after (Jed, Dec 6); one tip a month at most. */
export const OFF_SEASON_DAYS = 30;
/** A season email the job missed is still useful for a week. */
export const SEASON_LATE_DAYS = 7;
/** An account with games but no time zone (none was ever scheduled) is read in Central time. */
export const FALLBACK_ZONE = "America/Chicago";

/** "2026-12-11": the calendar date of an instant in a time zone. */
export function localDate(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

/** The hour (0 to 23) of an instant in a time zone. */
export function localHour(at: Date, timeZone: string): number {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", hourCycle: "h23" }).format(at));
}

/** "2026-12-11" moved by whole days. */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** How far a time zone is ahead of UTC at an instant, in milliseconds. */
function offsetAt(at: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(at));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second")) - Math.floor(at / 1000) * 1000;
}

/** The instant a wall-clock time happens on a date in a time zone ("9:00 AM on Dec 10 in Chicago"), across daylight saving. */
export function zonedTime(date: string, hour: number, minute: number, timeZone: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const wall = Date.UTC(y, m - 1, d, hour, minute);
  let at = wall - offsetAt(wall, timeZone);
  // Once more, for a day the clocks change.
  at = wall - offsetAt(at, timeZone);
  return new Date(at);
}

/**
 * A game the job reads, not a partner's copy: a scheduled game with a start
 * time, or a game started on the spot and ended, which gets the recap only
 * (Jed, Dec 6).
 */
export interface ScheduledGame {
  id: string;
  ownerId: string;
  /** "draft" is scheduled and not started; "live" has started; "ended" was called. */
  status: "draft" | "live" | "ended";
  /** Its start time; for a game started on the spot, when it started. */
  startsAt: Date;
  /** Its own time zone; for a game started on the spot, that of the game the account last scheduled before it ended, or Central. */
  timeZone: string;
  /** Started on the spot, never scheduled: recap only. */
  spot?: boolean;
  /** When the start time was last set (0053). */
  scheduledAt: Date;
  /** The game's own reminder switch (0047). */
  reminders: boolean;
  /** Its recap counts were saved at End game (0052). */
  recapSaved: boolean;
}

export interface EmailOwner {
  reminderEmails: boolean;
  recapEmails: boolean;
}

export type GameEmailKind = "day_before" | "pre_game" | "recap";

export interface DueGameEmail {
  ownerId: string;
  kind: GameEmailKind;
  /** The games' local date, "2026-12-11": one email per kind per owner per day. */
  key: string;
  games: ScheduledGame[];
}

const byStart = (a: ScheduledGame, b: ScheduledGame) => a.startsAt.getTime() - b.startsAt.getTime();

/** Every game email due now, by owner and day. `owners` holds each owner's two switches. */
export function dueGameEmails(games: readonly ScheduledGame[], owners: ReadonlyMap<string, EmailOwner>, now: Date): DueGameEmail[] {
  const days = new Map<string, ScheduledGame[]>();
  for (const game of games) {
    const key = `${game.ownerId}|${localDate(game.startsAt, game.timeZone)}`;
    days.set(key, [...(days.get(key) ?? []), game]);
  }

  const due: DueGameEmail[] = [];
  const t = now.getTime();
  for (const [groupKey, dayGames] of days) {
    const [ownerId, date] = groupKey.split("|");
    const owner = owners.get(ownerId);
    if (!owner) continue;
    const sorted = [...dayGames].sort(byStart);
    const zone = sorted[0].timeZone;

    if (owner.reminderEmails) {
      const scheduled = sorted.filter((game) => game.status === "draft" && game.reminders);

      // The day before, at 9 AM, for the games scheduled by then; not once the 90-minute email is due.
      const dayBeforeAt = zonedTime(addDays(date, -1), DAY_BEFORE_HOUR, 0, zone).getTime();
      const forDayBefore = scheduled.filter((game) => game.scheduledAt.getTime() <= dayBeforeAt);
      if (forDayBefore.length > 0 && t >= dayBeforeAt && t < forDayBefore[0].startsAt.getTime() - PRE_GAME_MINUTES * MINUTE) {
        due.push({ ownerId, kind: "day_before", key: date, games: forDayBefore });
      }

      // 90 minutes before the day's first game, and only then (Jed, Dec 6): when
      // that game was scheduled inside its 90 minutes, the day gets none. The
      // first game is the first with its reminder switch on, started or not; a
      // game started on the spot was never scheduled and doesn't count.
      const early = (game: ScheduledGame) => game.scheduledAt.getTime() <= game.startsAt.getTime() - PRE_GAME_MINUTES * MINUTE;
      const first = sorted.find((game) => !game.spot && game.reminders);
      if (first && first.status === "draft" && early(first)) {
        const start = first.startsAt.getTime();
        const forPreGame = scheduled.filter(early);
        if (t >= start - PRE_GAME_MINUTES * MINUTE && t < start) due.push({ ownerId, kind: "pre_game", key: date, games: forPreGame });
      }
    }

    if (owner.recapEmails) {
      const called = sorted.filter((game) => game.status === "ended" && game.recapSaved);
      const recapAt = zonedTime(addDays(date, 1), RECAP_HOUR, 0, zone).getTime();
      if (called.length > 0 && t >= recapAt && t < recapAt + RECAP_LATE_HOURS * HOUR) due.push({ ownerId, kind: "recap", key: date, games: called });
    }
  }
  return due;
}

/**
 * A host's game a booth partner joined (SPEC, Booth Partner Invite; Jed,
 * Dec 6): the partner gets the 90-minute email only, under their own
 * reminder switch, when they joined at least 90 minutes before it starts.
 */
export interface PartnerGame {
  /** The host's game. */
  id: string;
  partnerId: string;
  startsAt: Date;
  timeZone: string;
  joinedAt: Date;
}

export interface DuePartnerEmail {
  partnerId: string;
  /** "partner-2026-12-11": apart from the partner's own games' email that day. */
  key: string;
  games: PartnerGame[];
}

/** The partners' 90-minute emails due now: before the day's first game they joined in time for, as for a host. */
export function duePartnerEmails(games: readonly PartnerGame[], now: Date): DuePartnerEmail[] {
  const days = new Map<string, PartnerGame[]>();
  for (const game of games) {
    if (game.joinedAt.getTime() > game.startsAt.getTime() - PRE_GAME_MINUTES * MINUTE) continue;
    const key = `${game.partnerId}|${localDate(game.startsAt, game.timeZone)}`;
    days.set(key, [...(days.get(key) ?? []), game]);
  }
  const due: DuePartnerEmail[] = [];
  const t = now.getTime();
  for (const [groupKey, dayGames] of days) {
    const [partnerId, date] = groupKey.split("|");
    const sorted = [...dayGames].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
    const start = sorted[0].startsAt.getTime();
    if (t >= start - PRE_GAME_MINUTES * MINUTE && t < start) due.push({ partnerId, key: `partner-${date}`, games: sorted });
  }
  return due;
}

/** An account as the off-season emails see it. */
export interface TipsAccount {
  id: string;
  tipsEmails: boolean;
  sports: readonly string[];
  /** The time zone of its latest scheduled game, or null when it never scheduled one. */
  timeZone: string | null;
  /** It has called (ended) at least one game. */
  calledAny: boolean;
  /** Its latest game that started or was due to start, up to now. */
  lastGameAt: Date | null;
  /** Its next scheduled game. */
  nextGameAt: Date | null;
  /** Tips sent so far, and when the last went. */
  tipsSent: number;
  lastTipAt: Date | null;
  /** Season emails already sent, by key ("basketball-2027"). */
  seasonsSent: ReadonlySet<string>;
}

export type DueOffSeason = { kind: "tip"; key: string; index: number } | { kind: "season"; key: string; season: SeasonStart };

/** No game in the 30 days before now or after it, and at least one game ever called (Jed, Dec 6). */
export function isOffSeason(account: TipsAccount, now: Date): boolean {
  if (!account.calledAny) return false;
  const t = now.getTime();
  if (account.lastGameAt && t - account.lastGameAt.getTime() < OFF_SEASON_DAYS * DAY) return false;
  if (account.nextGameAt && account.nextGameAt.getTime() - t < OFF_SEASON_DAYS * DAY) return false;
  return true;
}

/** The season email due for this account now, if any: two weeks before a sport it calls, for a week. */
function dueSeason(account: TipsAccount, now: Date, zone: string): DueOffSeason | null {
  // Nothing scheduled soon: someone with games coming up is already set for the season.
  if (account.nextGameAt && account.nextGameAt.getTime() - now.getTime() < OFF_SEASON_DAYS * DAY) return null;
  const today = localDate(now, zone);
  const year = Number(today.slice(0, 4));
  for (const season of SEASON_STARTS) {
    if (!account.sports.includes(season.sport)) continue;
    for (const startYear of [year, year + 1]) {
      const start = `${startYear}-${String(season.month).padStart(2, "0")}-${String(season.day).padStart(2, "0")}`;
      const from = addDays(start, -SEASON_NOTICE_DAYS);
      const until = addDays(from, SEASON_LATE_DAYS);
      const key = `${season.sport}-${startYear}`;
      if (today >= from && today < until && !account.seasonsSent.has(key)) return { kind: "season", key, season };
    }
  }
  return null;
}

/** The off-season email due for this account now: a season email first, else the next tip. */
export function dueOffSeason(account: TipsAccount, now: Date): DueOffSeason | null {
  if (!account.tipsEmails || !account.calledAny) return null;
  const zone = account.timeZone ?? FALLBACK_ZONE;
  const hour = localHour(now, zone);
  if (hour < OFF_SEASON_HOURS.from || hour >= OFF_SEASON_HOURS.to) return null;

  const season = dueSeason(account, now, zone);
  if (season) return season;

  if (!isOffSeason(account, now) || account.tipsSent >= TIPS.length) return null;
  if (account.lastTipAt && now.getTime() - account.lastTipAt.getTime() < OFF_SEASON_DAYS * DAY) return null;
  return { kind: "tip", key: String(account.tipsSent + 1), index: account.tipsSent };
}
