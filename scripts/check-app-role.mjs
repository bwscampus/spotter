// Verifies the least-privilege app role against a migrated database (DB-6).
// Adapted from papaspuzzles. Run after `npm run migrate` with APP_DB_PASSWORD set:
//
//   MIGRATION_DATABASE_URL=postgresql://postgres:...@host/db \
//   APP_DATABASE_URL=postgresql://app_rw_login:...@host/db \
//   node scripts/check-app-role.mjs
//
// Local/CI only: everything it writes is rolled back, except a probe table it
// creates and drops to test default privileges.
import pg from "pg";

const ownerUrl = process.env.MIGRATION_DATABASE_URL;
const appUrl = process.env.APP_DATABASE_URL;
if (!ownerUrl || !appUrl) {
  console.error("Set MIGRATION_DATABASE_URL (owner) and APP_DATABASE_URL (app_rw_login).");
  process.exit(1);
}

let failures = 0;
function expect(condition, okMsg, badMsg) {
  if (condition) {
    console.log(`  ✓ ${okMsg}`);
  } else {
    console.log(`  ✗ ${badMsg}`);
    failures += 1;
  }
}

/** Runs sql inside a savepoint and expects it to fail with one of the given SQLSTATE codes. */
async function expectRefused(client, label, sql, params, codes) {
  await client.query("savepoint probe");
  try {
    await client.query(sql, params);
    expect(false, "", `${label} should be refused`);
  } catch (err) {
    expect(codes.includes(err.code), `${label} refused`, `${label} failed with unexpected ${err.code}: ${err.message}`);
  }
  await client.query("rollback to savepoint probe");
}

const owner = new pg.Client({ connectionString: ownerUrl });
const app = new pg.Client({ connectionString: appUrl });
await owner.connect();
await app.connect();

try {
  console.log("• role attributes");
  const { rows: me } = await app.query(
    `select current_user as name, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole,
            pg_has_role(current_user, 'app_rw', 'member') as in_app_rw
     from pg_roles where rolname = current_user`,
  );
  const r = me[0];
  expect(r.name === "app_rw_login", "connected as app_rw_login", `connected as ${r.name}`);
  expect(
    !r.rolsuper && !r.rolbypassrls && !r.rolcreatedb && !r.rolcreaterole,
    "not superuser, no BYPASSRLS/CREATEDB/CREATEROLE",
    `unexpected attributes: ${JSON.stringify(r)}`,
  );
  expect(r.in_app_rw, "member of app_rw", "not a member of app_rw");

  console.log("• runtime query paths (rolled back)");
  await app.query("begin");
  let userId = null;
  let otherId = null;
  try {
    const stamp = Date.now();
    ({
      rows: [{ id: userId }],
    } = await app.query(`insert into users (google_sub, email, name) values ($1, $2, 'Probe') returning id`, [`probe-${stamp}`, `probe-${stamp}@example.com`]));
    ({
      rows: [{ id: otherId }],
    } = await app.query(`insert into users (google_sub, email) values ($1, $2) returning id`, [`probe-other-${stamp}`, `probe-other-${stamp}@example.com`]));
    expect(true, "insert users");

    const {
      rows: [approved],
    } = await app.query("update users set approved = true where id = $1 returning approved_at", [userId]);
    expect(approved.approved_at !== null, "approve a user (approved_at stamped)", "approved_at not stamped");

    await app.query(`insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + interval '30 days')`, ["a".repeat(64), userId]);
    await app.query("delete from sessions where user_id = $1", [userId]);
    expect(true, "insert/delete sessions");

    // Sign-in (0039): Better Auth's sessions, linked accounts, link tokens and rate limits.
    await app.query(`insert into auth_sessions (id, token, user_id, expires_at) values (gen_random_uuid(), $1, $2, now() + interval '7 days')`, [
      "probe-session-token-" + stamp,
      userId,
    ]);
    await app.query(`insert into auth_accounts (id, account_id, provider_id, user_id) values (gen_random_uuid(), $1, 'google', $2)`, [
      `probe-sub-${stamp}`,
      userId,
    ]);
    await app.query(`insert into auth_verifications (id, identifier, value, expires_at) values (gen_random_uuid(), $1, '{}', now() + interval '15 minutes')`, [
      `probe-${stamp}`,
    ]);
    await app.query(`insert into auth_rate_limits (id, key, count, last_request) values (gen_random_uuid(), $1, 1, 0)`, [`probe-${stamp}`]);
    await app.query("update users set email_verified = true where id = $1", [userId]);
    const {
      rows: [stamped],
    } = await app.query("select email_verified_at from users where id = $1", [userId]);
    expect(stamped.email_verified_at !== null, "Better Auth's tables, and email_verified stamps email_verified_at", "email_verified_at not stamped");
    await expectRefused(
      app,
      "a second link of the same Google account",
      `insert into auth_accounts (id, account_id, provider_id, user_id) values (gen_random_uuid(), $1, 'google', $2)`,
      [`probe-sub-${stamp}`, otherId],
      ["23505"],
    );

    // Onboarding screen 1 (0041): the answers and the done stamp, and nothing outside the lists.
    await app.query(
      `update users set name = 'Probe', sports = '{ice_hockey,soccer,other}', other_sports = '{Rugby}', announcer_roles = '{play_by_play,color}', onboarded_at = now() where id = $1`,
      [userId],
    );
    expect(true, "save onboarding screen 1's answers");
    await expectRefused(app, "a sport the screen doesn't offer", `update users set sports = '{curling}' where id = $1`, [userId], ["23514"]);

    // Onboarding screen 3 (0044): the done stamp, set by the first team's save or its Not now.
    await app.query(`update users set first_roster_at = now() where id = $1`, [userId]);
    expect(true, "mark onboarding screen 3 done (0044)");

    // Onboarding screen 2 (0042): the pick as a code, the typed one, the done stamp.
    await app.query(`update users set how_heard = 'ai', how_heard_which = 'ChatGPT', how_heard_at = now() where id = $1`, [userId]);
    expect(true, "save onboarding screen 2's answer");
    await expectRefused(app, "a how-heard code the screen doesn't offer", `update users set how_heard = 'billboard' where id = $1`, [userId], ["23514"]);
    await expectRefused(
      app,
      "a typed one with Another announcer",
      `update users set how_heard = 'announcer', how_heard_which = 'Pat' where id = $1`,
      [userId],
      ["23514"],
    );

    const {
      rows: [{ id: rosterId }],
    } = await app.query(`select public.save_roster($1, $2::jsonb, $3::jsonb) as id`, [
      userId,
      JSON.stringify({ school: "Probe High", sport: "football" }),
      JSON.stringify([{ jersey: "22", last_name: "Langan", season_stats: { rush_att: 3, junk: "x" } }]),
    ]);
    expect(Boolean(rosterId), "save_roster()", "save_roster() returned nothing");

    // The Teams tab (0045): when each part was saved, written beside the save.
    await app.query("update rosters set roster_at = now(), stats_at = null, schedule_at = schedule_at where id = $1 and owner_id = $2", [rosterId, userId]);
    expect(true, "date a team's roster, stats and schedule (0045)");

    const {
      rows: [player],
    } = await app.query("select id, season_stats from roster_players where roster_id = $1", [rosterId]);
    expect(
      JSON.stringify(player.season_stats) === JSON.stringify({ rush_att: 3 }),
      "clean_season_stats() keeps only football keys",
      `season_stats saved as ${JSON.stringify(player.season_stats)}`,
    );

    const {
      rows: [{ matched }],
    } = await app.query(`select public.set_season_stats($1, $2, $3::jsonb) as matched`, [
      userId,
      rosterId,
      JSON.stringify({ as_of: "2026-10-06", players: [{ id: player.id, stats: { rush_att: 5 } }] }),
    ]);
    expect(matched === 1, "set_season_stats()", `set_season_stats() matched ${matched}`);

    const {
      rows: [{ id: gameId }],
    } = await app.query(
      `insert into called_games (owner_id, home_roster_id, home_school, away_school, sport)
       values ($1, $2, 'Probe High', 'Other High', 'football') returning id`,
      [userId, rosterId],
    );
    await app.query("insert into game_feedback (game_id, owner_id, rating, blockers) values ($1, $2, 4, '{slow}')", [gameId, userId]);
    await app.query(
      `insert into app_events (owner_id, name, env, app_version, session_id, props)
       values ($1, 'game_started', 'preview', 'abc1234', gen_random_uuid(), '{}')`,
      [userId],
    );
    expect(true, "insert called_games, game_feedback, app_events");

    console.log("• draft games (0025)");
    const {
      rows: [draft],
    } = await app.query(
      `insert into called_games (owner_id, status, started_at, game_date, home_roster_id) values ($1, 'draft', null, current_date + 3, $2) returning id, status`,
      [userId, rosterId],
    );
    expect(draft?.status === "draft", "insert a draft game with one team and no start time", "draft insert failed");
    const {
      rows: [started],
    } = await app.query(
      `update called_games set status = 'live', started_at = now(), home_school = 'Probe High', away_school = 'Other High'
        where id = $1 and owner_id = $2 and status = 'draft' returning id`,
      [draft.id, userId],
    );
    expect(started?.id === draft.id, "start a draft in place, same id", "starting a draft failed");
    await expectRefused(app, "a draft with no date", `insert into called_games (owner_id, status, started_at) values ($1, 'draft', null)`, [userId], ["23514"]);
    await expectRefused(
      app,
      "a live game with no schools",
      `insert into called_games (owner_id, status, game_date) values ($1, 'live', current_date)`,
      [userId],
      ["23514"],
    );
    await expectRefused(
      app,
      "a draft naming another owner's roster",
      `insert into called_games (owner_id, status, started_at, game_date, away_roster_id) values ($1, 'draft', null, current_date, $2)`,
      [otherId, rosterId],
      ["23503"],
    );
    await app.query(`insert into called_games (owner_id, status, started_at, game_date) values ($1, 'draft', null, current_date - 15)`, [userId]);
    await app.query("select public.delete_stale_drafts()");
    const {
      rows: [{ stale }],
    } = await app.query("select count(*)::int as stale from called_games where owner_id = $1 and status = 'draft' and game_date < current_date - 14", [userId]);
    expect(stale === 0, "delete_stale_drafts() removes drafts 15 days past", `delete_stale_drafts() left ${stale}`);

    console.log("• scheduled games (0046)");
    const {
      rows: [scheduled],
    } = await app.query(
      `insert into called_games (owner_id, status, started_at, game_date, home_roster_id, starts_at, time_zone, neutral_site, name_picks)
       values ($1, 'draft', null, current_date + 3, $2, now() + interval '3 days', 'America/Chicago', true, '{}') returning id`,
      [userId, rosterId],
    );
    expect(Boolean(scheduled?.id), "insert a scheduled draft with its start time, zone and neutral mark", "scheduled draft insert failed");
    await expectRefused(
      app,
      "a start time without its zone",
      `insert into called_games (owner_id, status, started_at, game_date, starts_at) values ($1, 'draft', null, current_date, now())`,
      [userId],
      ["23514"],
    );

    console.log("• reminders and final score (0047)");
    const {
      rows: [reminded],
    } = await app.query("update called_games set reminders = false where id = $1 and owner_id = $2 returning reminders", [scheduled.id, userId]);
    expect(reminded?.reminders === false, "turn a scheduled game's reminder emails off", "reminder update failed");
    await expectRefused(
      app,
      "half a final score",
      `insert into called_games (owner_id, status, started_at, ended_at, game_date, home_school, away_school, home_score)
       values ($1, 'ended', now(), now(), current_date, 'Probe High', 'Other High', 3)`,
      [userId],
      ["23514"],
    );

    console.log("• when a game was made (0048)");
    const {
      rows: [made],
    } = await app.query("select created_at is not null as dated from called_games where id = $1", [scheduled.id]);
    expect(made?.dated === true, "a new game is dated when it's made", "created_at missing");

    console.log("• account settings (0049)");
    const {
      rows: [prefs],
    } = await app.query("update users set display_mode = 'night', reminder_emails = false where id = $1 returning display_mode, recap_emails", [userId]);
    expect(prefs?.display_mode === "night" && prefs.recap_emails === true, "save Night booth and an email switch", "account settings update failed");
    await expectRefused(app, "a display mode that isn't Light or Night booth", "update users set display_mode = 'dark' where id = $1", [userId], ["23514"]);

    console.log("• team storylines and coach, board layouts (0050)");
    const {
      rows: [notes],
    } = await app.query("update rosters set storylines = $3, coach = 'Coach Probe' where id = $1 and owner_id = $2 returning cardinality(storylines) as n", [
      rosterId,
      userId,
      ["Won nine straight", "First title since 2019"],
    ]);
    expect(notes?.n === 2, "save a team's storylines and coach", "storylines update failed");
    await expectRefused(app, "nine storylines", "update rosters set storylines = array_fill('x'::text, array[9]) where id = $1", [rosterId], ["23514"]);
    await expectRefused(app, "an empty coach line", "update rosters set coach = '  ' where id = $1", [rosterId], ["23514"]);
    const {
      rows: [layouts],
    } = await app.query(
      `update users set board_layouts = board_layouts || '{"basketball":"c"}'::jsonb where id = $1 returning board_layouts->>'basketball' as b`,
      [userId],
    );
    expect(layouts?.b === "c", "remember a sport's board", "board_layouts update failed");
    await expectRefused(app, "board layouts that aren't a map", "update users set board_layouts = '[]'::jsonb where id = $1", [userId], ["23514"]);

    console.log("• your own boards (0057) and the practice step (0056)");
    const {
      rows: [template],
    } = await app.query(
      `insert into board_templates (owner_id, sport, spec, name)
       values ($1, 'basketball', '{"columns":3}'::jsonb, 'One'), ($1, 'basketball', '{}'::jsonb, 'Two') returning sport`,
      [userId],
    );
    expect(template?.sport === "basketball", "save two boards of your own", "board_templates insert failed");
    await expectRefused(
      app,
      "a board with no name",
      `insert into board_templates (owner_id, sport, spec, name) values ($1, 'football', '{}'::jsonb, '')`,
      [userId],
      ["23514"],
    );
    await expectRefused(app, "a board that isn't a map", "update board_templates set spec = '[]'::jsonb where owner_id = $1", [userId], ["23514"]);
    const {
      rows: [practiced],
    } = await app.query("update users set practice_at = now() where id = $1 and practice_at is null returning id", [userId]);
    expect(Boolean(practiced), "mark the practice step done", "practice_at update failed");

    console.log("• booth partners (0031)");
    const {
      rows: [hostGame],
    } = await app.query(
      `insert into called_games (owner_id, status, started_at, game_date, home_roster_id) values ($1, 'draft', null, current_date + 2, $2) returning id`,
      [userId, rosterId],
    );
    const {
      rows: [joined],
    } = await app.query("select status, guest_game_id from public.booth_join($1, $2, 'code')", [otherId, hostGame.id]);
    expect(joined?.status === "ok" && Boolean(joined.guest_game_id), "booth_join() gives the guest his own draft", `booth_join() said ${joined?.status}`);
    const {
      rows: [guestRow],
    } = await app.query("select owner_id, booth_guest, home_roster_id from called_games where id = $1", [joined.guest_game_id]);
    expect(
      guestRow?.owner_id === otherId && guestRow.booth_guest === true && guestRow.home_roster_id === null,
      "the guest's row is his, marked booth_guest, and points at no roster",
      `guest row ${JSON.stringify(guestRow)}`,
    );
    const extra = [];
    for (const label of ["booth-b", "booth-c"]) {
      const {
        rows: [{ id }],
      } = await app.query("insert into users (google_sub, email, approved) values ($1, $2, true) returning id", [
        `${label}-${Date.now()}`,
        `${label}-${Date.now()}@example.com`,
      ]);
      extra.push(id);
    }
    await app.query("select public.booth_join($1, $2, 'code')", [extra[0], hostGame.id]);
    const {
      rows: [full],
    } = await app.query("select status from public.booth_join($1, $2, 'code')", [extra[1], hostGame.id]);
    expect(full?.status === "full", "a third guest is refused", `a third guest got ${full?.status}`);
    await expectRefused(
      app,
      "a guest's row naming the host's roster",
      `insert into called_games (owner_id, status, started_at, game_date, home_roster_id, booth_guest) values ($1, 'draft', null, current_date, $2, true)`,
      [otherId, rosterId],
      ["23503"],
    );
    await expectRefused(
      app,
      "a membership whose guest game is someone else's",
      `insert into booth_members (host_game_id, host_id, guest_id, guest_game_id, slot, method) values ($1, $2, $3, $1, 1, 'code')`,
      [hostGame.id, userId, extra[1]],
      ["23503", "23505"],
    );
    await expectRefused(
      app,
      "a join code with a 0, O, 1, I or L",
      `insert into booth_invites (game_id, owner_id, code) values ($1, $2, 'AB0C')`,
      [hostGame.id, userId],
      ["23514"],
    );
    await app.query(`update called_games set status = 'live', started_at = now(), home_school = 'Probe High', away_school = 'Other High' where id = $1`, [
      hostGame.id,
    ]);
    await app.query(`insert into booth_invites (game_id, owner_id, code) values ($1, $2, 'AB2C')`, [hostGame.id, userId]);
    await app.query(`update called_games set status = 'ended', ended_at = now() where id = $1`, [hostGame.id]);
    const { rowCount: invitesLeft } = await app.query("select 1 from booth_invites where game_id = $1", [hostGame.id]);
    // 0054: the invite stays, so the link can say the game is over.
    expect(invitesLeft === 1, "ending the host's game keeps its link row (0054)", `${invitesLeft} invite(s) left`);
    const { rowCount: draftsLeft } = await app.query("select 1 from called_games where id = $1", [joined.guest_game_id]);
    expect(draftsLeft === 0, "ending it deletes a guest's draft that never started", "the guest's draft was left");
    await app.query("select public.end_stale_booth_games()");
    expect(true, "end_stale_booth_games() runs as the app");

    console.log("• the booth-partner invite (0054)");
    const {
      rows: [booth],
    } = await app.query(
      `insert into called_games (owner_id, status, started_at, game_date, home_roster_id) values ($1, 'draft', null, current_date + 2, $2) returning id`,
      [userId, rosterId],
    );
    await app.query(`insert into booth_invites (game_id, owner_id, token_hash) values ($1, $2, repeat('a', 64))`, [booth.id, userId]);
    expect(true, "an invite with a link and no code");
    const {
      rows: [first],
    } = await app.query("select guest_game_id from public.booth_join($1, $2, 'link')", [otherId, booth.id]);
    const {
      rows: [second],
    } = await app.query("select guest_game_id from public.booth_join($1, $2, 'link')", [extra[0], booth.id]);
    const {
      rows: [start],
    } = await app.query("select status from public.booth_start($1, $2)", [otherId, booth.id]);
    const {
      rows: [hostAfter],
    } = await app.query("select status from called_games where id = $1", [booth.id]);
    expect(
      start?.status === "teams" && hostAfter?.status === "draft",
      "a partner's start never starts the host's game",
      `start ${start?.status}, host ${hostAfter?.status}`,
    );
    const {
      rows: [notHost],
    } = await app.query("select public.booth_remove($1, $2, $3) as removed", [extra[1], booth.id, otherId]);
    expect(notHost?.removed === false, "only the host can remove a partner", "someone else removed a partner");
    // The first partner opened their board (as booth_start does with both teams there); the second never did.
    await app.query(`update called_games set status = 'live', started_at = now(), home_school = 'Probe High', away_school = 'Other High' where id = $1`, [
      first.guest_game_id,
    ]);
    const {
      rows: [removed],
    } = await app.query("select public.booth_remove($1, $2, $3) as removed", [userId, booth.id, otherId]);
    const {
      rows: [kept],
    } = await app.query("select status from called_games where id = $1", [first.guest_game_id]);
    expect(
      removed?.removed === true && kept?.status === "ended",
      "Remove ends the partner's opened board and keeps it",
      `removed ${removed?.removed}, row ${kept?.status}`,
    );
    const {
      rows: [rejoin],
    } = await app.query("select status from public.booth_join($1, $2, 'link')", [otherId, booth.id]);
    expect(rejoin?.status === "removed", "a removed partner can't join again", `rejoin said ${rejoin?.status}`);
    const {
      rows: [leaving],
    } = await app.query("select public.booth_leave($1, $2) as left", [extra[0], booth.id]);
    const { rowCount: draftGone } = await app.query("select 1 from called_games where id = $1", [second.guest_game_id]);
    expect(leaving?.left === true && draftGone === 0, "Leave game takes a board never opened", `left ${leaving?.left}, ${draftGone} row(s)`);
    await app.query("insert into booth_invite_emails (owner_id) values ($1)", [userId]);
    await app.query("delete from called_games where id = $1", [booth.id]);
    expect(true, "an invite email counted, and the host's game deleted with its partners");

    console.log("• ownership and admin guards");
    await expectRefused(
      app,
      "save_roster() for another owner's roster id",
      `select public.save_roster($1, $2::jsonb, '[]'::jsonb)`,
      [otherId, JSON.stringify({ id: rosterId, school: "Probe High", sport: "football" })],
      ["P0001"],
    );
    await expectRefused(
      app,
      "a player under another owner's roster",
      `insert into roster_players (roster_id, owner_id, sort_order, last_name) values ($1, $2, 0, 'X')`,
      [rosterId, otherId],
      ["23503"],
    );
    await expectRefused(
      app,
      "a game naming another owner's roster",
      `insert into called_games (owner_id, home_roster_id, home_school, away_school) values ($1, $2, 'A', 'B')`,
      [otherId, rosterId],
      ["23503"],
    );
    const {
      rows: [{ id: quietGameId }],
    } = await app.query(`insert into called_games (owner_id, home_school, away_school) values ($1, 'Probe High', 'Other High') returning id`, [userId]);
    await expectRefused(
      app,
      "feedback on another owner's game",
      `insert into game_feedback (game_id, owner_id, rating) values ($1, $2, 3)`,
      [quietGameId, otherId],
      ["23503"],
    );
    await expectRefused(app, "the app making a user admin", "update users set is_admin = true where id = $1", [userId], ["P0001"]);
    await expectRefused(
      app,
      "the app creating an admin",
      `insert into users (google_sub, email, is_admin) values ('probe-admin', 'a@example.com', true)`,
      [],
      ["P0001"],
    );
    await expectRefused(app, "the app giving itself Pro (0055)", "update users set plan = 'pro' where id = $1", [userId], ["P0001"]);
    // The probe finished sign-up's first screen above, so the database already made it one of the first 12 (0055):
    // flipping the flag either way is the app changing it.
    const {
      rows: [{ free_forever: grantedFree }],
    } = await app.query("select free_forever from users where id = $1", [userId]);
    expect(grantedFree === true, "the first accounts to finish sign-up are free forever (0055)", "free_forever not granted on onboarding");
    await expectRefused(app, "the app changing free forever (0055)", "update users set free_forever = not free_forever where id = $1", [userId], ["P0001"]);
    await expectRefused(app, "the app adding game passes (0055)", "update users set game_passes = 5 where id = $1", [userId], ["P0001"]);
    await expectRefused(
      app,
      "the app creating a Pro account (0055)",
      `insert into users (google_sub, email, plan) values ('probe-pro', 'p@example.com', 'pro')`,
      [],
      ["P0001"],
    );
    console.log("• Founding Announcer cards (0058)");
    // The owner prints one card; the app may only use it once it has a drop date, once, and only then turn the benefit on.
    await owner.query("delete from promo_codes where code = 'SC-0000'");
    await owner.query("insert into promo_codes (code) values ('SC-0000')");
    await expectRefused(app, "the app adding a card", "insert into promo_codes (code) values ('SC-0001')", [], ["P0001"]);
    await expectRefused(app, "the app removing a card", "delete from promo_codes where code = 'SC-0000'", [], ["P0001"]);
    await expectRefused(app, "the app renaming a card", "update promo_codes set code = 'SC-0002' where code = 'SC-0000'", [], ["P0001"]);
    await expectRefused(
      app,
      "the app giving itself the benefit with no card",
      "update users set founding_announcer = true, free_forever = true where id = $1",
      [otherId],
      ["P0001"],
    );
    await expectRefused(
      app,
      "the app creating a founding account",
      `insert into users (google_sub, email, founding_announcer) values ('probe-f', 'f@example.com', true)`,
      [],
      ["P0001"],
    );
    await expectRefused(
      app,
      "using a card with no drop date",
      "update promo_codes set redeemed_by = $1, redeemed_at = now() where code = 'SC-0000'",
      [otherId],
      ["P0001"],
    );
    await app.query("update promo_codes set dropped_on = '2026-12-04' where code = 'SC-0000'");
    await app.query("update promo_codes set redeemed_by = $1, redeemed_at = now() where code = 'SC-0000'", [otherId]);
    await app.query("update users set founding_announcer = true, free_forever = true where id = $1", [otherId]);
    const {
      rows: [founder],
    } = await app.query("select founding_announcer, free_forever from users where id = $1", [otherId]);
    expect(founder.founding_announcer && founder.free_forever, "the app can turn the benefit on for an account holding a used card", "benefit not granted");
    await expectRefused(app, "using a card twice", "update promo_codes set redeemed_by = $1, redeemed_at = now() where code = 'SC-0000'", [userId], ["P0001"]);
    await expectRefused(app, "the app taking the benefit off", "update users set founding_announcer = false where id = $1", [otherId], ["P0001"]);
    await expectRefused(app, "the app giving a card holder Pro", "update users set plan = 'pro' where id = $1", [otherId], ["P0001"]);
    // An account deleting itself lets go of its card, which stays used.
    await app.query("savepoint del_card");
    try {
      await app.query("delete from users where id = $1", [otherId]);
      const {
        rows: [kept],
      } = await app.query("select redeemed_by, redeemed_at is not null as used from promo_codes where code = 'SC-0000'");
      expect(kept.redeemed_by === null && kept.used === true, "deleting an account leaves its card used", `card after delete: ${JSON.stringify(kept)}`);
    } catch (err) {
      expect(false, "", `deleting an account holding a card failed: ${err.code} ${err.message}`);
    }
    await app.query("rollback to savepoint del_card");

    for (const view of ["usage_by_user", "pending_approvals", "recent_client_errors"]) {
      await expectRefused(app, `reading admin.${view}`, `select * from admin.${view}`, [], ["42501"]);
    }

    console.log("• rosters: colour, heard-as, facts, caps (0006, 0012, 0029)");
    const {
      rows: [{ approved: newApproved }],
    } = await app.query("select approved from users where id = $1", [otherId]);
    expect(newApproved === true, "a new user starts approved (0013)", "a new user starts unapproved");

    const {
      rows: [{ id: wholeId }],
    } = await app.query(`select public.save_roster($1, $2::jsonb, $3::jsonb) as id`, [
      userId,
      JSON.stringify({ school: "Whole High", sport: "football", primary_color: "#1A2B3C" }),
      JSON.stringify([
        {
          jersey: "7",
          last_name: "Fifita",
          heard_as: ["fafitaga"],
          facts: ["  Two picks last week  ", "", "Committed to Cal Poly"],
          season_stats: { int_td: 1, fr_td: 2 },
        },
      ]),
    ]);
    // An older client: no colour, heard_as or facts keys. All three are kept.
    await app.query(`select public.save_roster($1, $2::jsonb, $3::jsonb)`, [
      userId,
      JSON.stringify({ id: wholeId, school: "Whole High", sport: "football" }),
      JSON.stringify([{ jersey: "#7", last_name: "Fifita" }]),
    ]);
    const {
      rows: [whole],
    } = await app.query(
      `select r.primary_color, p.heard_as, p.facts, p.storyline
       from rosters r join roster_players p on p.roster_id = r.id where r.id = $1`,
      [wholeId],
    );
    expect(
      whole.primary_color === "#1a2b3c" &&
        whole.heard_as.join() === "fafitaga" &&
        whole.facts.join("|") === "Two picks last week|Committed to Cal Poly" &&
        whole.storyline === "Two picks last week",
      "save_roster() writes and keeps colour, heard_as and facts, and the first fact as the storyline",
      `save_roster() left ${JSON.stringify(whole)}`,
    );
    // An editor from before facts sends its one storyline: it is the one fact.
    await app.query(`select public.save_roster($1, $2::jsonb, $3::jsonb)`, [
      userId,
      JSON.stringify({ id: wholeId, school: "Whole High", sport: "football" }),
      JSON.stringify([{ jersey: "7", last_name: "Fifita", storyline: "Back from injury" }]),
    ]);
    const {
      rows: [legacy],
    } = await app.query(`select p.facts from roster_players p where p.roster_id = $1`, [wholeId]);
    expect(legacy.facts.join("|") === "Back from injury", "save_roster() makes an old storyline the one fact", `save_roster() left ${JSON.stringify(legacy)}`);
    // Career and game lines (0051): saved when sent, kept when not.
    await app.query(`select public.save_roster($1, $2::jsonb, $3::jsonb)`, [
      userId,
      JSON.stringify({ id: wholeId, school: "Whole High", sport: "football" }),
      JSON.stringify([
        { jersey: "7", last_name: "Fifita", career_lines: ["YDS 2,140, TD 18"], game_lines: [{ date: "2026-09-04", opponent: "Lakeview", line: "YDS 212" }] },
      ]),
    ]);
    await app.query(`select public.save_roster($1, $2::jsonb, $3::jsonb)`, [
      userId,
      JSON.stringify({ id: wholeId, school: "Whole High", sport: "football" }),
      JSON.stringify([{ jersey: "7", last_name: "Fifita" }]),
    ]);
    const {
      rows: [lines],
    } = await app.query(`select p.career_lines, p.game_lines from roster_players p where p.roster_id = $1`, [wholeId]);
    expect(
      lines.career_lines.join() === "YDS 2,140, TD 18" && lines.game_lines.length === 1 && lines.game_lines[0].opponent === "Lakeview",
      "save_roster() writes career and game lines and keeps them for a client that doesn't send them (0051)",
      `save_roster() left ${JSON.stringify(lines)}`,
    );
    // What an uploaded board said about a player (0062): the same rule.
    const boardSaid = { jersey: "7", last_name: "Fifita", hometown: "Fresno, Calif.", bats: "L", throws: "R", extra: { tag: "Captain" } };
    for (const player of [boardSaid, { jersey: "7", last_name: "Fifita" }]) {
      await app.query(`select public.save_roster($1, $2::jsonb, $3::jsonb)`, [
        userId,
        JSON.stringify({ id: wholeId, school: "Whole High", sport: "football" }),
        JSON.stringify([player]),
      ]);
    }
    const {
      rows: [said],
    } = await app.query(`select hometown, bats, throws, extra from roster_players where roster_id = $1`, [wholeId]);
    expect(
      said.hometown === "Fresno, Calif." && said.bats === "L" && said.throws === "R" && said.extra?.tag === "Captain",
      "save_roster() writes a board's hometown, hands and notes and keeps them for a client that doesn't send them (0062)",
      `save_roster() left ${JSON.stringify(said)}`,
    );
    await app.query(`update rosters set cards = '[{"kind":"coach"}]' where id = $1 and owner_id = $2`, [wholeId, userId]);
    await expectRefused(app, "team boxes that aren't a list", "update rosters set cards = '{}'::jsonb where id = $1", [wholeId], ["23514"]);
    await expectRefused(
      app,
      "save_roster() with more than 60 game lines",
      `select public.save_roster($1, $2::jsonb, $3::jsonb)`,
      [
        userId,
        JSON.stringify({ id: wholeId, school: "Whole High", sport: "football" }),
        JSON.stringify([{ jersey: "7", last_name: "Fifita", game_lines: Array.from({ length: 61 }, () => ({ date: "", opponent: "A", line: "YDS 1" })) }]),
      ],
      ["23514"],
    );
    await expectRefused(
      app,
      "a storyline setup that isn't an object (0051)",
      `update called_games set storyline_setup = '[]'::jsonb where owner_id = $1`,
      [userId],
      ["23514"],
    );

    console.log("• the prep board's player order (0061)");
    const saveOrder = "insert into board_orders (game_id, roster_id, owner_id, sections) values ($1, $2, $3, $4::jsonb)";
    await app.query(`${saveOrder} on conflict (game_id, roster_id) do update set sections = excluded.sections`, [
      gameId,
      rosterId,
      userId,
      '{"start":["start:probe|1"]}',
    ]);
    const {
      rows: [savedOrder],
    } = await app.query("select sections from board_orders where game_id = $1 and owner_id = $2", [gameId, userId]);
    expect(
      savedOrder?.sections?.start?.[0] === "start:probe|1",
      "the app saves and reads a board order",
      `board order read back ${JSON.stringify(savedOrder)}`,
    );
    await app.query("delete from board_orders where game_id = $1", [gameId]);
    await expectRefused(app, "a board order that crosses accounts", saveOrder, [gameId, rosterId, otherId, "{}"], ["23503"]);
    await expectRefused(app, "a board order that isn't an object", saveOrder, [gameId, rosterId, userId, "[]"], ["23514"]);

    console.log("• the post-game recap (0052)");
    const {
      rows: [recapPlayer],
    } = await app.query("select id from roster_players where roster_id = $1 and owner_id = $2 limit 1", [rosterId, userId]);
    // Before the game has a row for this player: with one there, the primary key would refuse it first (23505).
    await expectRefused(
      app,
      "a recap row that crosses accounts",
      "insert into game_recap_players (owner_id, game_id, player_id) values ($1, $2, $3)",
      [otherId, gameId, recapPlayer.id],
      ["23503"],
    );
    const {
      rows: [recapRow],
    } = await app.query("insert into game_recap_players (owner_id, game_id, player_id, said, opened) values ($1, $2, $3, 4, 3) returning said", [
      userId,
      gameId,
      recapPlayer.id,
    ]);
    expect(recapRow?.said === 4, "save a player's counts for a game", "recap row insert failed");
    await app.query(
      "update called_games set cards_shown = 12, recap_at = now(), recap_home_players = 1, recap_away_players = 0 where id = $1 and owner_id = $2",
      [gameId, userId],
    );
    expect(true, "date a game's recap and count its tiles");
    await expectRefused(
      app,
      "a count past 9999",
      "update game_recap_players set said = 10000 where game_id = $1 and owner_id = $2",
      [gameId, userId],
      ["23514"],
    );
    await app.query("delete from game_recap_players where game_id = $1 and owner_id = $2", [gameId, userId]);
    expect(true, "delete a game's recap rows");

    console.log("• game-day emails (0053)");
    await app.query("update users set tips_emails = false where id = $1", [userId]);
    expect(true, "turn tips off");
    const {
      rows: [startSet],
    } = await app.query(
      "update called_games set starts_at = now() + interval '2 days', time_zone = 'America/Chicago' where id = $1 and owner_id = $2 returning scheduled_at",
      [gameId, userId],
    );
    expect(startSet?.scheduled_at instanceof Date, "setting a start time dates it (scheduled_at)", "scheduled_at was not set");
    const {
      rows: [claimed],
    } = await app.query("insert into email_sends (owner_id, kind, key) values ($1, 'day_before', '2026-12-11') on conflict do nothing returning status", [
      userId,
    ]);
    expect(claimed?.status === "sending", "claim an email before sending it", "email_sends insert failed");
    const { rowCount: claimedAgain } = await app.query(
      "insert into email_sends (owner_id, kind, key) values ($1, 'day_before', '2026-12-11') on conflict do nothing",
      [userId],
    );
    expect(claimedAgain === 0, "the same email can't be claimed twice", "a second claim went in");
    await expectRefused(app, "an email kind that doesn't exist", "insert into email_sends (owner_id, kind, key) values ($1, 'spam', 'x')", [userId], ["23514"]);
    await app.query("delete from email_sends where owner_id = $1", [userId]);
    expect(true, "delete an account's sent emails");
    const {
      rows: [{ stats }],
    } = await app.query(`select public.clean_season_stats('{"int_td": 1, "fr_td": 2, "x": 3}'::jsonb) as stats`);
    expect(
      JSON.stringify(stats) === JSON.stringify({ fr_td: 2, int_td: 1 }),
      "clean_season_stats() keeps int_td and fr_td",
      `clean_season_stats() gave ${JSON.stringify(stats)}`,
    );
    const {
      rows: [{ identity }],
    } = await app.query(`select public.roster_player_identity('O''Neal''s Jr', '#22') as identity`);
    expect(identity === "onealjr|22", "roster_player_identity()", `roster_player_identity() gave ${identity}`);
    await expectRefused(
      app,
      "save_roster() with a storyline over 80 characters",
      `select public.save_roster($1, $2::jsonb, $3::jsonb)`,
      [userId, JSON.stringify({ school: "Whole High", sport: "football" }), JSON.stringify([{ last_name: "A", storyline: "x".repeat(81) }])],
      ["P0001"],
    );
    await expectRefused(
      app,
      "save_roster() with a fact over 80 characters",
      `select public.save_roster($1, $2::jsonb, $3::jsonb)`,
      [userId, JSON.stringify({ school: "Whole High", sport: "football" }), JSON.stringify([{ last_name: "A", facts: ["x".repeat(81)] }])],
      ["P0001"],
    );
    await expectRefused(
      app,
      "save_roster() with six facts",
      `select public.save_roster($1, $2::jsonb, $3::jsonb)`,
      [userId, JSON.stringify({ school: "Whole High", sport: "football" }), JSON.stringify([{ last_name: "A", facts: ["a", "b", "c", "d", "e", "f"] }])],
      ["P0001"],
    );
    await expectRefused(
      app,
      "save_roster() with a bad team colour",
      `select public.save_roster($1, $2::jsonb, '[]'::jsonb)`,
      [userId, JSON.stringify({ school: "Whole High", sport: "football", primary_color: "red" })],
      ["P0001"],
    );
    await expectRefused(
      app,
      "save_roster() with 9 heard-as forms",
      `select public.save_roster($1, $2::jsonb, $3::jsonb)`,
      [userId, JSON.stringify({ school: "Whole High", sport: "football" }), JSON.stringify([{ last_name: "A", heard_as: Array(9).fill("a") }])],
      ["P0001"],
    );
    await expectRefused(
      app,
      "save_roster() renaming another owner's team",
      `select public.save_roster($1, $2::jsonb, '[]'::jsonb)`,
      [otherId, JSON.stringify({ id: wholeId, school: "Taken", sport: "football" })],
      ["P0001"],
    );

    console.log("• schedule_games and set_schedule (0020)");
    const games = [
      { game_date: "2026-09-04", opponent: "Probe Valley", site: "H", team_score: 21, opponent_score: 14, is_league: false },
      { game_date: "2026-11-06", opponent: "Other High", site: "A", team_score: null, opponent_score: null, is_league: true },
    ];
    const saveSchedule = async () =>
      (await app.query("select public.set_schedule($1, $2, $3::jsonb) as saved", [userId, wholeId, JSON.stringify(games)])).rows[0].saved;
    const firstSave = await saveSchedule();
    const secondSave = await saveSchedule();
    const {
      rows: [{ count: scheduleRows }],
    } = await app.query("select count(*)::int as count from schedule_games where team_id = $1", [wholeId]);
    expect(
      firstSave === 2 && secondSave === 2 && scheduleRows === 2,
      "set_schedule() replaces: saved twice, two games",
      `set_schedule() saved ${firstSave} then ${secondSave}, ${scheduleRows} rows`,
    );
    await expectRefused(app, "set_schedule() for another owner's team", "select public.set_schedule($1, $2, '[]'::jsonb)", [otherId, wholeId], ["P0001"]);
    await expectRefused(
      app,
      "a game under another owner's team",
      `insert into schedule_games (team_id, owner_id, game_date, opponent, site) values ($1, $2, '2026-09-04', 'X', 'H')`,
      [wholeId, otherId],
      ["23503"],
    );
    await expectRefused(
      app,
      "set_schedule() with one score and not the other",
      "select public.set_schedule($1, $2, $3::jsonb)",
      [userId, wholeId, JSON.stringify([{ game_date: "2026-09-04", opponent: "X", site: "H", team_score: 3, opponent_score: null }])],
      ["23514"],
    );

    console.log("• app_events: the spec's names, visitors without an account, the daily cap stamp (0055)");
    const {
      rows: [{ received_at: receivedAt }],
    } = await app.query(
      `insert into app_events (owner_id, name, env, app_version, session_id, props)
       values ($1, 'game_started', 'preview', 'abc1234', gen_random_uuid(), '{}') returning received_at`,
      [userId],
    );
    await expectRefused(
      app,
      "an old dotted event name after 0055",
      `insert into app_events (owner_id, name, env, app_version, session_id, props)
       values ($1, 'game.started', 'preview', 'abc1234', gen_random_uuid(), '{}')`,
      [userId],
      ["23514"],
    );
    await app.query(
      `insert into app_events (owner_id, name, env, app_version, session_id)
       values (null, 'home_viewed', 'preview', 'abc1234', gen_random_uuid())`,
    );
    await expectRefused(
      app,
      "an account's event with no account",
      `insert into app_events (owner_id, name, env, app_version, session_id)
       values (null, 'game_started', 'preview', 'abc1234', gen_random_uuid())`,
      [],
      ["23514"],
    );
    await app.query("insert into feedback_answers (owner_id, question, answer) values ($1, 'upload', 'A PDF from the league site')", [userId]);
    await expectRefused(
      app,
      "an empty one-tap answer",
      "insert into feedback_answers (owner_id, question, answer) values ($1, 'upload', '   ')",
      [userId],
      ["23514"],
    );
    expect(receivedAt !== null, "insert the new event names (received_at stamped)", "received_at not stamped");

    console.log("• usage_begin / usage_finish (0009, 0017, 0043)");
    const begin = async (owner, route) => (await app.query("select public.usage_begin($1, $2) as reply", [owner, route])).rows[0].reply;
    const reserved = await begin(userId, "roster_import");
    expect(
      reserved.ok === true && typeof reserved.id === "string" && typeof reserved.nonce === "string",
      "usage_begin() reserves a row",
      `usage_begin() said ${JSON.stringify(reserved)}`,
    );
    // 0017: no wait between two calls.
    const again = await begin(userId, "roster_import");
    expect(
      again.ok === true && again.id !== reserved.id,
      "usage_begin() takes a second call straight away (0017)",
      `second usage_begin() said ${JSON.stringify(again)}`,
    );
    const upload = await begin(userId, "upload");
    expect(
      upload.ok === true && typeof upload.id === "string",
      "usage_begin() takes the upload route (0043)",
      `usage_begin('upload') said ${JSON.stringify(upload)}`,
    );
    const signedOut = await begin(null, "livestats");
    const unknown = await begin(userId, "nope");
    expect(
      signedOut.code === "signed_out" && unknown.code === "unknown_route",
      "usage_begin() answers signed_out and unknown_route",
      `usage_begin() said ${JSON.stringify(signedOut)} / ${JSON.stringify(unknown)}`,
    );
    const finish = (owner, id, nonce, cost) =>
      app.query("select public.usage_finish($1, $2, $3, true, 'anthropic', 100, 20, 0, $4, 900)", [owner, id, nonce, cost]);
    await finish(otherId, reserved.id, reserved.nonce, 1);
    await finish(userId, reserved.id, otherId, 1);
    const {
      rows: [untouched],
    } = await app.query("select finished_at from usage where id = $1", [reserved.id]);
    expect(
      untouched.finished_at === null,
      "usage_finish() by another owner, or with a wrong nonce, changes nothing",
      "usage_finish() finished someone else's row",
    );
    await finish(userId, reserved.id, reserved.nonce, 99);
    const {
      rows: [finished],
    } = await app.query("select finished_at, cost_usd, ok from usage where id = $1", [reserved.id]);
    expect(
      finished.finished_at !== null && Number(finished.cost_usd) === 5 && finished.ok === true,
      "usage_finish() records the call, cost held to the route's ceiling",
      `usage_finish() left ${JSON.stringify(finished)}`,
    );
    // 0017: $8 a day per account. $5 so far; a second $5 call puts it over.
    await finish(userId, again.id, again.nonce, 5);
    const capped = await begin(userId, "roster_import");
    const cards = await begin(userId, "deepgram_token");
    expect(
      capped.ok === false && capped.code === "daily_cap" && capped.retry_after_s >= 1 && cards.ok === true,
      "usage_begin() stops an account at $8 a day, never its Deepgram token (0017)",
      `usage_begin() said ${JSON.stringify(capped)} / ${JSON.stringify(cards)}`,
    );
    await app.query("insert into usage (owner_id, route) values ($1, 'livestats')", [userId]);
    expect(true, "insert usage");

    console.log("• shared game logs (0008)");
    const share = (owner) => app.query("select public.share_game_log($1, 'football', true, 2, 10, 1, false, 'H4sI') as id", [owner]);
    const {
      rows: [{ id: sharedId }],
    } = await share(userId);
    const {
      rows: [hashed],
    } = await app.query(
      "select owner_hash = public.shared_log_owner_hash($2) as mine, owner_hash = public.shared_log_owner_hash($3) as theirs from shared_game_logs where id = $1",
      [sharedId, userId, otherId],
    );
    expect(hashed.mine && !hashed.theirs, "share_game_log() stamps the sharer's owner_hash", "owner_hash is wrong");
    for (let i = 0; i < 4; i += 1) await share(userId);
    await expectRefused(app, "a 6th shared log in 24 hours", "select public.share_game_log($1, null, false, 2, 1, 0, false, 'x')", [userId], ["P0001"]);
    await expectRefused(app, "share_game_log() signed out", "select public.share_game_log(null, null, false, 2, 1, 0, false, 'x')", [], ["42501"]);
    await expectRefused(
      app,
      "a shared log over 6 million characters",
      "select public.share_game_log($1, null, false, 2, 1, 0, false, repeat('x', 6000001))",
      [otherId],
      ["23514"],
    );
    await app.query("insert into shared_game_logs (scrub_version, records, log_gz_b64, owner_hash) values (2, 1, 'x', public.shared_log_owner_hash($1))", [
      otherId,
    ]);
    await app.query("select public.delete_expired_shared_logs()");
    expect(true, "insert shared_game_logs; delete_expired_shared_logs()");

    console.log("• upload consent and client errors (0010)");
    const {
      rows: [{ at: consentAt }],
    } = await app.query("select public.accept_upload_terms($1) as at", [userId]);
    const {
      rows: [{ at: consentAgain }],
    } = await app.query("select public.accept_upload_terms($1) as at", [userId]);
    const {
      rows: [{ accepted_upload_terms_at: otherConsent }],
    } = await app.query("select accepted_upload_terms_at from users where id = $1", [otherId]);
    expect(
      consentAt !== null && consentAgain.getTime() === consentAt.getTime() && otherConsent === null,
      "accept_upload_terms() stamps only its owner, once",
      `accept_upload_terms() gave ${consentAt} / ${consentAgain}, other ${otherConsent}`,
    );
    await expectRefused(app, "accept_upload_terms() signed out", "select public.accept_upload_terms(null)", [], ["42501"]);
    const recordError = async (owner, env) =>
      (await app.query("select public.record_client_error($1, $2, 'abc1234', '/teams', 'TypeError', 'x is undefined', 'd1') as ok", [owner, env])).rows[0].ok;
    expect(
      (await recordError(userId, "production")) === true &&
        (await recordError(userId, "staging")) === false &&
        (await recordError(null, "production")) === false,
      "record_client_error() writes for an owner and a known env only",
      "record_client_error() answered wrongly",
    );
    for (let i = 0; i < 19; i += 1) await recordError(userId, "preview");
    expect(
      (await recordError(userId, "preview")) === false && (await recordError(otherId, "preview")) === true,
      "record_client_error() stops at 20 an hour per account",
      "record_client_error() hourly limit not per account",
    );
    await app.query("insert into client_errors (owner_id, env) values ($1, 'preview')", [userId]);
    await app.query("select public.delete_old_client_errors()");
    expect(true, "insert client_errors; delete_old_client_errors()");

    console.log("• email/password accounts and their tokens (0016)");
    const passwordEmail = `probe-pw-${Date.now()}@example.com`;
    const {
      rows: [{ id: passwordUser }],
    } = await app.query(`insert into users (email, password_hash) values ($1, 'scrypt$probe') returning id`, [passwordEmail]);
    await app.query(`insert into email_tokens (token_hash, user_id, purpose, expires_at) values ($1, $2, 'reset', now() + interval '1 hour')`, [
      "b".repeat(64),
      passwordUser,
    ]);
    const {
      rows: [used],
    } = await app.query("update email_tokens set used_at = now() where token_hash = $1 and used_at is null returning user_id", ["b".repeat(64)]);
    expect(used?.user_id === passwordUser, "insert and consume email_tokens", "email_tokens consume failed");
    // 0039 (Dec 1): an emailed-link account has neither Google on this row nor a password, so the app may now make one.
    await app.query("savepoint link_only");
    await app.query("insert into users (email) values ('link.only.probe@example.com')");
    await app.query("rollback to savepoint link_only");
    expect(true, "a user with neither Google nor a password (an emailed-link account, 0039)");
    await expectRefused(
      app,
      "a second account on the same address, in other case",
      "insert into users (email, password_hash) values (upper($1), 'scrypt$probe')",
      [passwordEmail],
      ["23505"],
    );

    console.log("• sign-up source (0035) and the sign-in pause (0036)");
    await app.query("update users set signup_source = 'demo', signup_utm_source = 'newsletter_1' where id = $1", [passwordUser]);
    await expectRefused(
      app,
      "a sign-up source that is not on the list",
      "update users set signup_source = 'somewhere' where id = $1",
      [passwordUser],
      ["23514"],
    );
    await expectRefused(
      app,
      "a campaign word that is not a plain code",
      "update users set signup_utm_source = 'Dana <d@example.com>' where id = $1",
      [passwordUser],
      ["23514"],
    );
    const probeHash = "c".repeat(64);
    await app.query("insert into signin_lockouts (email_hash, failures) values ($1, 1)", [probeHash]);
    const {
      rows: [counted],
    } = await app.query("update signin_lockouts set failures = failures + 1 where email_hash = $1 returning failures", [probeHash]);
    await app.query("delete from signin_lockouts where email_hash = $1", [probeHash]);
    expect(counted?.failures === 2, "the app counts and clears wrong password tries", "signin_lockouts update failed");
    await expectRefused(
      app,
      "a lockout keyed by an address instead of its hash",
      "insert into signin_lockouts (email_hash, failures) values ('coach@example.com', 1)",
      [],
      ["23514"],
    );

    console.log("• setup choices (0037)");
    const {
      rows: [chosen],
    } = await app.query(
      "update users set display_name = 'Probe', football_template = 'F2', basketball_template = 'B3', court_home_side = 'left' where id = $1 returning football_template",
      [passwordUser],
    );
    expect(chosen?.football_template === "F2", "the app saves setup choices on its own account", "setup choices update failed");
    await expectRefused(
      app,
      "a football template from basketball's list",
      "update users set football_template = 'B1' where id = $1",
      [passwordUser],
      ["23514"],
    );
    await expectRefused(app, "a home side that is not left or right", "update users set court_home_side = 'middle' where id = $1", [passwordUser], ["23514"]);

    console.log("• About you (0023)");
    const {
      rows: [about],
    } = await app.query(
      "update users set sports = array['football', 'basketball'], announcer_roles = array['public_address'], onboarded_at = coalesce(onboarded_at, now()) where id = $1 returning sports, onboarded_at",
      [passwordUser],
    );
    expect(about?.sports?.length === 2 && about.onboarded_at !== null, "the app saves About you on its own account", "About you update failed");
    await expectRefused(app, "a sport that is not on the list", "update users set sports = array['curling'] where id = $1", [passwordUser], ["23514"]);
    // Ice hockey (0027): a sport an announcer calls, a team's sport, and its season numbers kept.
    await app.query("update users set sports = array['ice_hockey'] where id = $1", [passwordUser]);
    expect(true, "the app saves Ice hockey as a sport it calls (0027)");
    const {
      rows: [{ id: hockeyId }],
    } = await app.query(`select public.save_roster($1, $2::jsonb, $3::jsonb) as id`, [
      passwordUser,
      JSON.stringify({ school: "Probe Falcons", sport: "ice_hockey" }),
      JSON.stringify([{ jersey: "83", last_name: "Probe", position: "G", season_stats: { gp: 7, h_saves: 123, h_minutes: 179.5, h_plus_minus: -1, nope: 4 } }]),
    ]);
    const {
      rows: [hockeyRow],
    } = await app.query("select r.sport, p.season_stats from rosters r join roster_players p on p.roster_id = r.id where r.id = $1", [hockeyId]);
    expect(
      hockeyRow?.sport === "ice_hockey" &&
        hockeyRow.season_stats?.h_saves === 123 &&
        hockeyRow.season_stats?.h_minutes === 179.5 &&
        hockeyRow.season_stats?.h_plus_minus === -1 &&
        hockeyRow.season_stats?.nope === undefined,
      "the app saves an ice hockey team and keeps its numbers, dropping unknown keys (0027)",
      `ice hockey save read back ${JSON.stringify(hockeyRow)}`,
    );
    // Soccer (0028): its numbers are kept. The database keeps every sport's keys (the union); the app cleans by sport.
    const {
      rows: [{ id: soccerId }],
    } = await app.query(`select public.save_roster($1, $2::jsonb, $3::jsonb) as id`, [
      passwordUser,
      JSON.stringify({ school: "Probe United", sport: "soccer" }),
      JSON.stringify([
        { jersey: "1", last_name: "Keeper", position: "GK", season_stats: { gp: 12, s_saves: 59, s_minutes: 960.5, s_shutouts: 5, h_goals: 3 } },
      ]),
    ]);
    const {
      rows: [soccerRow],
    } = await app.query("select p.season_stats from roster_players p where p.roster_id = $1", [soccerId]);
    expect(
      soccerRow?.season_stats?.s_saves === 59 && soccerRow.season_stats?.s_minutes === 960.5 && soccerRow.season_stats?.h_goals === 3,
      "the app saves a soccer team's numbers (0028)",
      `soccer save read back ${JSON.stringify(soccerRow)}`,
    );
    await expectRefused(
      app,
      "a kind of announcing that is not on the list",
      "update users set announcer_roles = array['coach'] where id = $1",
      [passwordUser],
      ["23514"],
    );
    await app.query("update users set other_sports = array['Wrestling', 'Curling'] where id = $1", [passwordUser]);
    expect(true, "the app saves sports typed under Other (0026)");
    await expectRefused(
      app,
      "a typed sport over 40 characters",
      "update users set other_sports = array[repeat('x', 41)] where id = $1",
      [passwordUser],
      ["23514"],
    );
    await expectRefused(
      app,
      "more than ten typed sports",
      "update users set other_sports = array_fill('Golf'::text, array[11]) where id = $1",
      [passwordUser],
      ["23514"],
    );

    console.log("• the off switch and delete_my_account (0011, 0013)");
    await app.query("update users set approved = false where id = $1", [otherId]);
    const off = await begin(otherId, "deepgram_token");
    expect(off.code === "not_approved", "usage_begin() refuses a switched-off account", `usage_begin() said ${JSON.stringify(off)}`);
    await expectRefused(
      app,
      "share_game_log() for a switched-off account",
      "select public.share_game_log($1, null, false, 2, 1, 0, false, 'x')",
      [otherId],
      ["42501"],
    );
    await app.query("update users set approved = true where id = $1", [otherId]);
    await begin(otherId, "livestats");
    await share(otherId);
    await app.query(`select public.save_roster($1, '{"school": "Other High", "sport": "football"}'::jsonb, '[]'::jsonb)`, [otherId]);
    await app.query("select public.delete_my_account($1)", [otherId]);
    const {
      rows: [left],
    } = await app.query(
      `select
         (select count(*)::int from users where id = $1) as other_users,
         (select count(*)::int from rosters where owner_id = $1) as other_rosters,
         (select count(*)::int from usage where owner_id = $1) as other_usage,
         (select count(*)::int from client_errors where owner_id = $1) as other_errors,
         (select count(*)::int from shared_game_logs where owner_hash = public.shared_log_owner_hash($1)) as other_logs,
         (select count(*)::int from shared_game_logs where owner_hash = public.shared_log_owner_hash($2)) as my_logs,
         (select count(*)::int from rosters where owner_id = $2) as my_rosters`,
      [otherId, userId],
    );
    expect(
      left.other_users + left.other_rosters + left.other_usage + left.other_errors + left.other_logs === 0 && left.my_logs === 5 && left.my_rosters === 2,
      "delete_my_account() removes that account and its shared logs, and nobody else's",
      `after delete_my_account(): ${JSON.stringify(left)}`,
    );
    await expectRefused(app, "delete_my_account() signed out", "select public.delete_my_account(null)", [], ["42501"]);
  } catch (err) {
    expect(false, "", `runtime query failed: ${err.code} ${err.message}`);
  }
  await app.query("rollback");

  console.log("• DDL and owner-only objects");
  await app.query("begin");
  await expectRefused(app, "create table", "create table probe_ddl (id int)", [], ["42501"]);
  await expectRefused(app, "alter table users", "alter table users add column probe int", [], ["42501"]);
  await expectRefused(app, "drop table rosters", "drop table rosters", [], ["42501"]);
  await expectRefused(app, "truncate app_events", "truncate app_events", [], ["42501"]);
  await expectRefused(app, "read schema_migrations", "select * from schema_migrations", [], ["42501"]);
  await expectRefused(app, "create role", "create role probe_role", [], ["42501"]);
  await app.query("rollback");

  console.log("• default privileges cover tables added by later migrations");
  await owner.query("create table if not exists probe_default_privs (id serial primary key, v text)");
  try {
    await app.query(`insert into probe_default_privs (v) values ('x')`);
    const { rowCount } = await app.query("select 1 from probe_default_privs");
    expect(rowCount === 1, "app can read/write a newly created table", "new table row not visible");
  } catch (err) {
    expect(false, "", `new table not accessible: ${err.code} ${err.message}`);
  } finally {
    await owner.query("drop table if exists probe_default_privs");
  }
} finally {
  await owner.query("delete from promo_codes where code = 'SC-0000'").catch(() => {});
  await app.end();
  await owner.end();
}

console.log(failures ? `\n${failures} check(s) failed` : "\nall app-role checks passed");
process.exit(failures ? 1 : 0);
