import { stripSuffix } from "@/lib/rosters/suffix";
import { namesTeam } from "@/lib/storylines/compute";
import { plain } from "@/lib/upload/problems";
import { hasPlayed, type FeedPlayer, type FeedTeam, type LiveBox, type RosterPlayer, type RosterTeam, type StatLine } from "./box";
import type { LiveView, Read } from "./view";

// Whose numbers the feed's are (Jed, Dec 29). On the server only: the browser gets lines already tied to our own players.

/** "05" is "5"; "0" and "00" are two players. */
export function sameJersey(a: string | null, b: string | null): boolean {
  if (!a || !b) return false;
  const [x, y] = [a.trim(), b.trim()];
  return x === y || (/^\d+$/.test(x) && /^\d+$/.test(y) && Number(x) > 0 && Number(x) === Number(y));
}

const surname = (text: string) => plain(stripSuffix(text));
export const sameSurname = (a: string, b: string) => surname(a) !== "" && surname(a) === surname(b);

function sameLast(theirs: FeedPlayer, ours: string): boolean {
  const last = surname(ours);
  if (!last) return false;
  if (theirs.last !== null) return surname(theirs.last) === last;
  // One name field: "Pruitt, Jaylen", or "Jaylen Pruitt" ending in the whole surname.
  const comma = theirs.name.indexOf(",");
  if (comma > 0) return surname(theirs.name.slice(0, comma)) === last;
  const whole = surname(theirs.name);
  return whole === last || whole.endsWith(` ${last}`);
}

export type Matched = { lines: Map<string, StatLine>; matched: number; unmatched: FeedPlayer[] };

/** The feed's players on our roster. Two that fit one player, or one that fits two, are nobody. */
export function matchPlayers(feed: readonly FeedPlayer[], roster: readonly RosterPlayer[]): Matched {
  const found = feed.map((p) => roster.filter((r) => sameJersey(p.number, r.jersey) && sameLast(p, r.last)));
  const claims = new Map<string, number>();
  for (const fits of found) if (fits.length === 1) claims.set(fits[0].id, (claims.get(fits[0].id) ?? 0) + 1);
  const lines = new Map<string, StatLine>();
  const unmatched: FeedPlayer[] = [];
  let matched = 0;
  feed.forEach((p, i) => {
    const [only] = found[i];
    if (found[i].length === 1 && claims.get(only.id) === 1) {
      matched++;
      lines.set(only.id, p.line);
    } else unmatched.push(p);
  });
  return { lines, matched, unmatched };
}

/** This many players with the same number and last name say it's the same team, whatever the feed calls it. */
const ENOUGH_PLAYERS = 5;

/** Fewer than this, over both teams, and it isn't this game. */
const SURE_PLAYERS = 2;

export type Oriented = { home: FeedTeam; away: FeedTeam; swapped: boolean };

/** Which of the feed's teams is our home team. Null when both teams can't be told for sure: it's another game. */
export function orient(box: LiveBox, home: RosterTeam, away: RosterTeam): Oriented | null {
  const is = (feed: FeedTeam, team: RosterTeam) =>
    (feed.name !== null && namesTeam(feed.name, team)) || matchPlayers(feed.players, team.players).matched >= ENOUGH_PLAYERS;
  const straight = is(box.home, home) && is(box.away, away);
  const swapped = is(box.home, away) && is(box.away, home);
  if (straight === swapped) return null;
  return straight ? { home: box.home, away: box.away, swapped } : { home: box.away, away: box.home, swapped };
}

export function viewOf(read: Read, home: RosterTeam, away: RosterTeam, gameDate: string | null, now: number): LiveView {
  const { box } = read;
  const teams = orient(box, home, away);
  // The feed keeps showing the school's last game until its next one starts: another date, or another opponent, isn't this game.
  const showing = { away: box.away.name, home: box.home.name, date: box.dates[0] ?? null };
  if (!teams || !gameDate || !box.dates.includes(gameDate)) return { state: "none", why: "other_game", showing };
  const [h, a] = [matchPlayers(teams.home.players, home.players), matchPlayers(teams.away.players, away.players)];
  // The same two schools' men and women can play on one day: the players say which game it is.
  const [feeds, ours] = [teams.home.players.length + teams.away.players.length, home.players.length + away.players.length];
  if (h.matched + a.matched < Math.min(SURE_PLAYERS, feeds, ours)) return { state: "none", why: "other_players", showing };
  const found = (team: FeedTeam, m: Matched) => ({ score: team.score, matched: m.matched, unmatched: m.unmatched.map(label) });
  return {
    state: "ok",
    status: box.status,
    period: box.period,
    clock: box.clock,
    home: found(teams.home, h),
    away: found(teams.away, a),
    missing: [...a.unmatched, ...h.unmatched].filter((player) => hasPlayed(player.line)).map(label),
    date: gameDate,
    lines: Object.fromEntries([...h.lines, ...a.lines].filter(([, line]) => hasPlayed(line))),
    ageMs: Math.max(0, now - read.readAt),
    quietMs: Math.max(0, now - read.changedAt),
    problem: read.problem,
  };
}

const label = (player: FeedPlayer) => [player.number && `#${player.number}`, player.name].filter(Boolean).join(" ");
