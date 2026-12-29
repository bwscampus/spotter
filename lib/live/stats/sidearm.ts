import type { FeedPlayer, FeedTeam, LiveBox, StatLine } from "./box";
import { sameJersey, sameSurname } from "./match";

// =============================================================================
// SIDEARM's live stats: its addresses and its field names, and the only file
// that knows either (Jed, Dec 29). Every name below is as it is in a real
// finished women's basketball game read on Dec 29. A field that isn't there, or
// isn't in the form that game had, is left out: never zero, never guessed.
//
// Checked against 85 real games, men's and women's, two of them being played.
// Not every school's feed starts in SIDEARM's own scoring (Game.Source): others
// have no PersonIds, and give their dates in UTC.
// =============================================================================

export const SPORTS = { mbball: "Men's basketball", wbball: "Women's basketball" } as const;
export type SidearmSport = keyof typeof SPORTS;
const isSport = (sport: string): sport is SidearmSport => Object.hasOwn(SPORTS, sport);

/** What's saved on a game: "client/mbball", by the school's name at SIDEARM. The same shape as migration 0064's check. */
const CLIENT = /^[A-Za-z0-9_-]{1,40}$/;
export type Feed = { client: string; sport: SidearmSport };
export function parseFeed(feed: string): Feed | null {
  const [client = "", sport = "", ...rest] = feed.split("/");
  return !rest.length && CLIENT.test(client) && isSport(sport) ? { client, sport } : null;
}

/** The feed on its host. Without `detail=full` it has the score and no players. */
export const feedPath = ({ client, sport }: Feed) => `/${client}/${sport}/game.json?detail=full`;
export const pageAddress = (feed: string) => (parseFeed(feed) ? `https://sidearmstats.com/${feed}/` : "");

/** SIDEARM's own live stats site. */
const PAGES = new Set(["sidearmstats.com", "www.sidearmstats.com"]);
const SITE = /^(?=.{4,100}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
/** Names that only mean something inside a network. What a name resolves to is checked too (lib/server/publicHost.ts). */
const INSIDE = /\.(internal|local|localhost|localdomain|lan|home|corp|intranet|private|test|invalid|example|onion|arpa)$/;

export type AddressProblem = "not_an_address" | "other_site" | "no_game";
/** A live stats page on a school's own site ("harborstate.com/sidearmstats/mbball/summary"). It doesn't say the school's name at SIDEARM. */
export type SchoolPage = { host: string; sport: SidearmSport };
export type Address = { ok: true; feed: string } | { ok: true; school: SchoolPage } | { ok: false; code: AddressProblem };

/** A pasted live stats address, down to what it names. Nothing else in it is ever used. */
export function parseAddress(text: string): Address {
  const typed = text.trim();
  if (!typed || typed.length > 300) return { ok: false, code: "not_an_address" };
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(typed) ? typed : `https://${typed}`);
  } catch {
    return { ok: false, code: "not_an_address" };
  }
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.port) return { ok: false, code: "not_an_address" };
  const [first = "", second = ""] = url.pathname.split("/").filter(Boolean);
  const sport = second.toLowerCase();
  if (PAGES.has(url.hostname)) {
    const feed = `${first}/${sport}`;
    return parseFeed(feed) ? { ok: true, feed } : { ok: false, code: "no_game" };
  }
  if (first.toLowerCase() !== "sidearmstats" || !SITE.test(url.hostname) || INSIDE.test(url.hostname)) return { ok: false, code: "other_site" };
  return isSport(sport) ? { ok: true, school: { host: url.hostname, sport } } : { ok: false, code: "no_game" };
}

export const schoolPageUrl = ({ host, sport }: SchoolPage) => new URL(`https://${host}/sidearmstats/${sport}/summary`);

/** The school's name at SIDEARM, from the page's own script. Null when it isn't there exactly once. */
export function folderIn(html: string): string | null {
  const found = new Set([...html.matchAll(/window\.livestats_foldername\s*=\s*(["'])([^"']*)\1/g)].map((match) => match[2]));
  const [folder] = found;
  return found.size === 1 && CLIENT.test(folder) ? folder : null;
}

const bare = (host: string) =>
  host
    .trim()
    .toLowerCase()
    .replace(/^www\./, "");
export const sameSite = (a: string | null, b: string) => a !== null && bare(a) === bare(b);

// -----------------------------------------------------------------------------
// Reading game.json
// -----------------------------------------------------------------------------

type Node = Record<string, unknown>;
const isNode = (value: unknown): value is Node => typeof value === "object" && value !== null && !Array.isArray(value);
const node = (value: unknown): Node => (isNode(value) ? value : {});
const list = (value: unknown): Node[] => (Array.isArray(value) ? value.slice(0, 100).filter(isNode) : []);
const text = (value: unknown): string | null => (typeof value === "string" ? value.trim().slice(0, 80) || null : null);
const whole = (value: unknown): number | null => (typeof value === "number" && Number.isInteger(value) && value >= 0 && value < 10_000 ? value : null);

/** A stat as the feed prints it: "14". */
const count = (value: unknown): string | undefined => {
  const found = text(value);
  return found && /^\d{1,3}$/.test(found) ? found : undefined;
};
/** "5-9", made and attempted. */
const shots = (value: unknown): string | undefined => {
  const found = /^(\d{1,3})-(\d{1,3})$/.exec(text(value) ?? "");
  return found && Number(found[1]) <= Number(found[2]) ? found[0] : undefined;
};
const made = (value: string) => Number(value.split("-")[0]);

function lineOf(row: Node): StatLine {
  const [pts, fg, tp, ft] = [count(row.Points), shots(row.Fgam), shots(row.Tpam), shots(row.Ftma)];
  // Points have to add up from the shots: if they don't, one of them is wrong, and none of them is shown.
  const adds = !pts || !fg || !tp || !ft || Number(pts) === 2 * made(fg) + made(tp) + made(ft);
  const line: Record<string, string | undefined> = {
    ...(adds ? { pts, fg, tp, ft } : {}),
    reb: count(row.TotalRebounds),
    ast: count(row.Assists),
    stl: count(row.Steals),
    blk: count(row.Blocks),
    to: count(row.Turnovers),
    pf: count(row.PersonalFouls),
    min: /^(\d{1,2})(:\d{2})?$/.exec(text(row.Minutes) ?? "")?.[1],
  };
  return Object.fromEntries(Object.entries(line).filter(([, value]) => value !== undefined)) as StatLine;
}

/** "S. BAYLOR" is Baylor. */
const lastIn = (name: string) => /^\S\.\s*(\S.*)$/.exec(name)?.[1] ?? null;

/**
 * Everyone the feed names for a team, once each. The numbers' rows say "S. BAYLOR", so full names come from the team's list,
 * by PersonId, or by number and last name in a feed that has none.
 */
function playersOf(stats: Node): FeedPlayer[] {
  const rows = list(node(node(stats.PlayerGroups).Players).Values).filter((row) => text(row.Uni) && text(row.Name));
  const people = list(stats.Players).flatMap((person) => {
    const [number, last, id] = [text(person.UniformNumber), text(person.LastName), text(person.PersonId)];
    return number && last ? [{ number, last, id, name: [text(person.FirstName), last].filter(Boolean).join(" ") }] : [];
  });
  type Person = (typeof people)[number];
  const byName = (row: Node, person: Person) => sameJersey(text(row.Uni), person.number) && sameSurname(lastIn(text(row.Name)!) ?? "", person.last);
  const rowOf = (person: Person): Node | null => {
    const same = person.id ? rows.filter((row) => text(row.PersonId) === person.id) : [];
    if (same.length) return same.length === 1 ? same[0] : null;
    const fits = rows.filter((row) => byName(row, person));
    return fits.length === 1 && people.filter((other) => byName(fits[0], other)).length === 1 ? fits[0] : null;
  };
  const taken = new Set<Node>();
  const found = people.map((person) => {
    const row = rowOf(person);
    if (row) taken.add(row);
    return { person, row };
  });
  const named = found.flatMap(({ person: { number, last, name }, row }): FeedPlayer[] =>
    // A row left over with this number is most likely them: the row speaks for itself, and they aren't two players.
    row || !rows.some((r) => !taken.has(r) && sameJersey(text(r.Uni), number)) ? [{ number, last, name, line: row ? lineOf(row) : {} }] : [],
  );
  const rest = rows.flatMap((row): FeedPlayer[] => {
    if (taken.has(row)) return [];
    const [number, name] = [text(row.Uni) as string, text(row.Name) as string];
    return [{ number, name, last: lastIn(name), line: lineOf(row) }];
  });
  return [...named, ...rest];
}

const teamOf = (game: Node, stats: Node): FeedTeam => ({ name: text(game.Name), score: whole(game.Score), players: playersOf(stats) });

const ORDINALS = ["", "1st", "2nd", "3rd", "4th"];
/** "3rd quarter", "2nd half", "OT". */
function periodOf(game: Node): string | null {
  const [period, regulation, name] = [whole(game.Period), whole(game.PeriodsRegulation), text(node(game.Rules).PeriodName)];
  if (!period || !regulation) return null;
  if (period > regulation) return period === regulation + 1 ? "OT" : `${period - regulation}OT`;
  return name && ORDINALS[period] ? `${ORDINALS[period]} ${name.toLowerCase()}` : null;
}

/** "12/21/2026" as "2026-12-21". */
function dateOf(value: unknown): string | null {
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text(value) ?? "");
  return us ? `${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}` : null;
}

/** The days a game with a UTC start (DateUTC) is on, from the East Coast to Hawaii. Its Date is the UTC day: the next one for an evening game. */
function datesOf(game: Node): string[] {
  const utc = text(game.DateUTC);
  if (!utc) return [dateOf(game.Date)].filter((date) => date !== null);
  const at = Date.parse(/(Z|[+-]\d\d:?\d\d)$/i.test(utc) ? utc : `${utc}Z`);
  if (Number.isNaN(at)) return [];
  return [...new Set([5, 10].map((hours) => new Date(at - hours * 3_600_000).toISOString().slice(0, 10)))];
}

/** game.json as a box score, or null when it isn't one we can read. Leaders, SeasonStats and Plays are never looked at. */
export function readSidearm(json: unknown): LiveBox | null {
  const game = node(node(json).Game);
  const stats = node(node(json).Stats);
  const [home, away] = [teamOf(node(game.HomeTeam), node(stats.HomeTeam)), teamOf(node(game.VisitingTeam), node(stats.VisitingTeam))];
  if (!home.name || !away.name) return null;
  const status = game.IsComplete === true ? "final" : game.HasStarted === true ? "live" : game.HasStarted === false ? "before" : "unknown";
  const seconds = whole(game.ClockSeconds);
  const playing = status === "live";
  return {
    status,
    period: playing ? periodOf(game) : null,
    clock: playing && seconds !== null ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : null,
    dates: datesOf(game),
    site: text(game.ClientHostname),
    home,
    away,
  };
}
