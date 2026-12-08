// Loads the made-up practice teams (lib/practice/basketball.json) into one
// account: both teams with their players, season stats and schedules, and
// their game as a scheduled game. Used by scripts/seed-practice.mjs and by
// test/db/practiceSeed.test.ts. Every school and player is invented.
//
// Run it again and it replaces the teams instead of adding copies (a team is
// one school, sport, gender, level and season per account: rosters.roster_key),
// and it doesn't add the game twice.
//
// All or nothing: one transaction, through the same database functions the
// app saves with (save_roster 0038, set_schedule 0020).

/** The UTC instant of a wall-clock time ("2026-12-11", "19:00") in an IANA time zone. */
export function zonedInstant(date, time, timeZone) {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
      .formatToParts(new Date(guess))
      .map((part) => [part.type, part.value]),
  );
  const shown = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute));
  return new Date(guess - (shown - guess));
}

/**
 * Seeds the practice teams for one owner. `client` is a connected pg client.
 * Returns the two team ids (by key) and the scheduled game's id.
 */
export async function seedPractice(client, ownerId, data, { timeZone = "America/Chicago" } = {}) {
  await client.query("begin");
  try {
    const ids = {};
    for (const team of data.teams) {
      const players = team.players.map((player) => ({ ...player, stats_as_of: team.stats_as_of }));
      const {
        rows: [{ id }],
      } = await client.query("select public.save_roster($1, $2, $3) as id", [ownerId, JSON.stringify(team.roster), JSON.stringify(players)]);
      await client.query("select public.set_schedule($1, $2, $3)", [ownerId, id, JSON.stringify(team.schedule)]);
      // The team's own storylines (0050, 0051), dated like its uploads.
      await client.query(
        "update rosters set roster_at = now(), stats_at = now(), schedule_at = now(), storylines = $3::text[], storylines_at = now() where id = $1 and owner_id = $2",
        [id, ownerId, team.storylines ?? []],
      );
      ids[team.key] = id;
    }

    const { home, away, game_date, local_time } = data.matchup;
    const homeTeam = data.teams.find((team) => team.key === home);
    const startsAt = zonedInstant(game_date, local_time, timeZone);
    const existing = await client.query(
      "select id from called_games where owner_id = $1 and status = 'draft' and home_roster_id = $2 and away_roster_id = $3 and game_date = $4::date",
      [ownerId, ids[home], ids[away], game_date],
    );
    let gameId = existing.rows[0]?.id;
    if (!gameId) {
      const {
        rows: [row],
      } = await client.query(
        `insert into called_games (owner_id, status, started_at, game_date, home_roster_id, away_roster_id, sport, starts_at, time_zone)
         values ($1, 'draft', null, $2::date, $3, $4, $5, $6, $7) returning id`,
        [ownerId, game_date, ids[home], ids[away], homeTeam.roster.sport, startsAt, timeZone],
      );
      gameId = row.id;
    }

    await client.query("commit");
    return { teams: ids, gameId };
  } catch (error) {
    // A failed rollback (a dropped connection) must not hide why the seed failed.
    await client.query("rollback").catch(() => {});
    throw error;
  }
}
