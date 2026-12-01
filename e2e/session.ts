import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { BrowserContext } from "@playwright/test";
import pg from "pg";
import { sslFor } from "@/scripts/ssl.mjs";

// =============================================================================
// A signed-in test account, made straight in the database (sign-up would send
// an email). Every account here is invented and is deleted by remove().
//
// An admin can only be made by the database owner: a trigger refuses it from
// the app's own role. So this connects with MIGRATION_DATABASE_URL (the owner)
// when it is set, as in CI, and with DATABASE_URL otherwise.
// =============================================================================

const SESSION_COOKIE = "__Host-spotter_session";

export interface TestAccount {
  userId: string;
  /** Puts this account's session cookie in a browser context. */
  signIn: (context: BrowserContext, baseURL: string) => Promise<void>;
  /** Deletes the account and everything it owns. */
  remove: () => Promise<void>;
  /** What setup has saved on the account so far. */
  setup: () => Promise<{ displayName: string | null; sports: string[]; roles: string[]; football: string | null; basketball: string | null; onboarded: boolean }>;
}

/** Makes the user row, makes it an admin if asked, and gives it a session. Returns the id and the cookie's value. */
async function createRows(db: pg.Client, options: { admin?: boolean; name?: string; fresh?: boolean }, made: { userId: string }): Promise<string> {
  const run = randomUUID();
  const user = await db.query<{ id: string }>(
    // `fresh`: an account that has not been through setup yet, so its first page is /setup.
    `insert into users (google_sub, email, name, approved, email_verified_at, onboarded_at)
     values ($1, $2, $3, true, now(), ${options.fresh ? "null" : "now()"}) returning id`,
    [`e2e-${run}`, `e2e-${run}@example.test`, options.name ?? "E2E Tester"],
  );
  made.userId = user.rows[0].id;

  if (options.admin) {
    // A superuser counts as a member of every role, the app's included, so the
    // admin guard would refuse even the owner here. Step around the trigger for
    // this one statement: a test database only, and only the owner can do it.
    await db.query("begin");
    await db.query("set local session_replication_role = replica");
    await db.query("update users set is_admin = true where id = $1", [made.userId]);
    await db.query("commit");
  }

  const token = randomBytes(32).toString("base64url");
  await db.query("insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + interval '1 hour')", [
    createHash("sha256").update(token).digest("hex"),
    made.userId,
  ]);
  return token;
}

export async function makeAccount(options: { admin?: boolean; name?: string; fresh?: boolean } = {}): Promise<TestAccount> {
  const url = process.env.MIGRATION_DATABASE_URL?.trim() || process.env.DATABASE_URL!;
  const db = new pg.Client({ connectionString: url, ssl: sslFor(url) });
  await db.connect();

  // Filled in as soon as the row exists, so a later failure can still delete it.
  const made = { userId: "" };
  let token: string;
  try {
    token = await createRows(db, options, made);
  } catch (error) {
    // Leave nothing behind: undo a half-made admin change, delete the account, hang up.
    await db.query("rollback").catch(() => {});
    if (made.userId) await db.query("delete from users where id = $1", [made.userId]).catch(() => {});
    await db.end().catch(() => {});
    throw error;
  }

  return {
    userId: made.userId,
    // Chromium refuses a Secure cookie set by URL on http://localhost, and takes it by domain and path.
    signIn: (context, baseURL) =>
      context.addCookies([{ name: SESSION_COOKIE, value: token, domain: new URL(baseURL).hostname, path: "/", secure: true, httpOnly: true, sameSite: "Lax" }]),
    remove: async () => {
      await db.query("delete from users where id = $1", [made.userId]);
      await db.end();
    },
    setup: async () => {
      const row = await db.query(
        `select display_name, sports, announcer_roles, football_template, basketball_template, onboarded_at is not null as onboarded
           from users where id = $1`,
        [made.userId],
      );
      const found = row.rows[0];
      return {
        displayName: found.display_name,
        sports: found.sports,
        roles: found.announcer_roles,
        football: found.football_template,
        basketball: found.basketball_template,
        onboarded: found.onboarded,
      };
    },
  };
}

// -----------------------------------------------------------------------------
// Email and password accounts, for the sign-in screens' tests (build phase 4).
// -----------------------------------------------------------------------------

export interface PasswordAccount {
  userId: string;
  email: string;
  /** A working emailed link's token, made straight in the database (no email is ever sent in a test). */
  issueLink: (purpose: "verify" | "reset", options?: { expired?: boolean }) => Promise<string>;
  /** True once the address has been confirmed. */
  confirmed: () => Promise<boolean>;
  remove: () => Promise<void>;
}

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

/** Forgets the wrong password tries counted against an address, so one test's pause can't leak into the next. */
export async function clearLockout(email: string): Promise<void> {
  const url = process.env.MIGRATION_DATABASE_URL?.trim() || process.env.DATABASE_URL!;
  const db = new pg.Client({ connectionString: url, ssl: sslFor(url) });
  await db.connect();
  try {
    await db.query("delete from signin_lockouts where email_hash = $1", [sha256(email.trim().toLowerCase())]);
  } finally {
    await db.end();
  }
}

/** Deletes an account a test made through the sign-up form, by its address. */
export async function removeAccountByEmail(email: string): Promise<{ existed: boolean; source: string | null; verified: boolean }> {
  const url = process.env.MIGRATION_DATABASE_URL?.trim() || process.env.DATABASE_URL!;
  const db = new pg.Client({ connectionString: url, ssl: sslFor(url) });
  await db.connect();
  try {
    const found = await db.query<{ signup_source: string | null; email_verified_at: Date | null }>(
      "delete from users where lower(email) = lower($1) returning signup_source, email_verified_at",
      [email],
    );
    return { existed: found.rows.length > 0, source: found.rows[0]?.signup_source ?? null, verified: Boolean(found.rows[0]?.email_verified_at) };
  } finally {
    await db.end();
  }
}

/**
 * An account that signs in with an email and a password. `passwordHash` comes
 * from the app's own hashPassword (lib/server/password.ts), so sign-in checks
 * it exactly as it would a real one. Confirmed unless `unconfirmed` is set.
 */
export async function makePasswordAccount(passwordHash: string, options: { unconfirmed?: boolean } = {}): Promise<PasswordAccount> {
  const url = process.env.MIGRATION_DATABASE_URL?.trim() || process.env.DATABASE_URL!;
  const db = new pg.Client({ connectionString: url, ssl: sslFor(url) });
  await db.connect();
  const email = `e2e-${randomUUID()}@example.test`;
  let userId = "";
  try {
    const user = await db.query<{ id: string }>(
      `insert into users (email, password_hash, approved, email_verified_at, onboarded_at)
       values ($1, $2, true, ${options.unconfirmed ? "null" : "now()"}, now()) returning id`,
      [email, passwordHash],
    );
    userId = user.rows[0].id;
  } catch (error) {
    await db.end().catch(() => {});
    throw error;
  }
  return {
    userId,
    email,
    issueLink: async (purpose, linkOptions = {}) => {
      const token = randomBytes(32).toString("base64url");
      await db.query(
        // A link must end after it was made, so an expired one was made an hour ago and ran out a minute ago.
        `insert into email_tokens (token_hash, user_id, purpose, created_at, expires_at)
         values ($1, $2, $3, ${linkOptions.expired ? "now() - interval '1 hour', now() - interval '1 minute'" : "now(), now() + interval '20 minutes'"})`,
        [sha256(token), userId, purpose],
      );
      return token;
    },
    confirmed: async () => {
      const row = await db.query<{ confirmed: boolean }>("select email_verified_at is not null as confirmed from users where id = $1", [userId]);
      return row.rows[0]?.confirmed ?? false;
    },
    remove: async () => {
      await db.query("delete from signin_lockouts where email_hash = $1", [sha256(email)]);
      await db.query("delete from users where id = $1", [userId]);
      await db.end();
    },
  };
}

// -----------------------------------------------------------------------------
// Made-up teams and games for a test account (Home's tests, build phase 6).
// Written straight into the database as the owner. Every name is made up.
// -----------------------------------------------------------------------------

export interface SeedTeam {
  school: string;
  sport?: string;
  color?: string;
  /** Players' surnames; the ones in `unsaid` get no pronunciation. */
  players: string[];
  unsaid?: string[];
  /** Season stats by surname, as the stats sheet would have saved them. */
  stats?: Record<string, Record<string, number>>;
  /** Schedule rows: days from today, opponent, and the score if played. */
  schedule?: Array<{ inDays: number; opponent: string; score?: [number, number] }>;
}

export interface SeedDraft {
  /** Days from today: 0 is today, 3 is three days on. */
  inDays: number;
  away?: string;
  home?: string;
  sport?: string;
}

export interface SeedGame {
  away: string;
  home: string;
  daysAgo: number;
  rating?: number;
}

/** "YYYY-MM-DD" for today plus some days, in this computer's own time zone: the browser's "today", which the database's (UTC) may not be. */
function localDay(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Gives an account teams, games still to come, and games already called. Returns each team's id by school. */
export async function seedAccount(userId: string, seed: { teams?: SeedTeam[]; drafts?: SeedDraft[]; games?: SeedGame[] }): Promise<Record<string, string>> {
  const url = process.env.MIGRATION_DATABASE_URL?.trim() || process.env.DATABASE_URL!;
  const db = new pg.Client({ connectionString: url, ssl: sslFor(url) });
  await db.connect();
  const ids: Record<string, string> = {};
  try {
    for (const team of seed.teams ?? []) {
      const sport = team.sport ?? "football";
      const roster = await db.query<{ id: string }>(
        `insert into rosters (owner_id, school, sport, roster_key, primary_color) values ($1, $2, $3, $4, $5) returning id`,
        [userId, team.school, sport, `${team.school}|${sport}|${randomUUID()}`.toLowerCase(), team.color ?? null],
      );
      ids[team.school] = roster.rows[0].id;
      for (const [index, last] of team.players.entries()) {
        await db.query(
          `insert into roster_players (roster_id, owner_id, sort_order, jersey, last_name, pronunciations, season_stats, stats_as_of)
           values ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            roster.rows[0].id,
            userId,
            index,
            String(index + 1),
            last,
            team.unsaid?.includes(last) ? [] : [`${last.toUpperCase()}`],
            team.stats?.[last] ? JSON.stringify(team.stats[last]) : null,
            team.stats?.[last] ? localDay(-2) : null,
          ],
        );
      }
      for (const game of team.schedule ?? []) {
        await db.query(
          `insert into schedule_games (team_id, owner_id, game_date, opponent, site, team_score, opponent_score, is_league)
           values ($1, $2, $3, $4, 'H', $5, $6, false)`,
          [roster.rows[0].id, userId, localDay(game.inDays), game.opponent, game.score?.[0] ?? null, game.score?.[1] ?? null],
        );
      }
    }
    for (const draft of seed.drafts ?? []) {
      await db.query(
        `insert into called_games (owner_id, status, started_at, game_date, sport, away_roster_id, home_roster_id, home_school, away_school)
         values ($1, 'draft', null, $2::date, $3, $4, $5, null, null)`,
        [userId, localDay(draft.inDays), draft.sport ?? "football", draft.away ? ids[draft.away] : null, draft.home ? ids[draft.home] : null],
      );
    }
    for (const game of seed.games ?? []) {
      const row = await db.query<{ id: string }>(
        // Linked to a seeded team of the same name, as a real game is; the names stay too, as a finished game keeps them.
        `insert into called_games (owner_id, status, started_at, ended_at, game_date, sport, home_school, away_school, home_roster_id, away_roster_id)
         values ($1, 'ended', now() - make_interval(days => $2), now() - make_interval(days => $2) + interval '2 hours', current_date - $2::int, 'football', $3, $4, $5, $6)
         returning id`,
        [userId, game.daysAgo, game.home, game.away, ids[game.home] ?? null, ids[game.away] ?? null],
      );
      if (game.rating) await db.query("insert into game_feedback (game_id, owner_id, rating) values ($1, $2, $3)", [row.rows[0].id, userId, game.rating]);
    }
  } finally {
    await db.end();
  }
  return ids;
}
