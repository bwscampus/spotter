import { sportLabel } from "@/lib/rosters/types";

// =============================================================================
// The Teams tab (SPEC, Home Screen, "Teams"): one row per team with its name
// and mascot, whether it has a roster, stats and a schedule, the games called
// with it and when it was last updated. Plain functions, so the list's sort,
// search, ages and hover color are tested without a browser.
// =============================================================================

/** When one kind of a team's information was last saved, or null when the team doesn't have it. */
export type Part = { has: boolean; at: string | null };

export interface TeamRow {
  id: string;
  school: string;
  mascot: string | null;
  sport: string;
  season: string | null;
  /** "#rrggbb" or null. Shown only as the name's color on hover (SPEC). */
  color: string | null;
  roster: Part;
  stats: Part;
  schedule: Part;
  gamesCalled: number;
  /** Scheduled games it's in: each is short a team once this one is deleted. */
  gamesScheduled: number;
  /** One of its games is live, so it can't be deleted until that ends. */
  live: boolean;
  /** ISO time of the team's last change. */
  updatedAt: string;
}

/** SPEC: "any info (roster, stats, schedule) that is more than eight days old" gets the warning. */
export const STALE_AFTER_DAYS = 8;

const DAY_MS = 24 * 60 * 60 * 1000;

/** What's said while a deleted team can still be put back. */
export function deletedLine(team: Pick<TeamRow, "school" | "mascot" | "gamesScheduled">): string {
  const n = team.gamesScheduled;
  const games = n === 0 ? "" : ` Its ${n === 1 ? "scheduled game" : `${n} scheduled games`} will need another team.`;
  return `${teamName(team)} deleted.${games}`;
}

/** Why a team in a live game stays. */
export const liveTeamLine = (team: Pick<TeamRow, "school" | "mascot">) => `${teamName(team)} is in a live game. End the game first, then delete the team.`;

/** "Los Angeles Rams": the school and the mascot. */
export function teamName(team: Pick<TeamRow, "school" | "mascot">): string {
  return team.mascot ? `${team.school} ${team.mascot}` : team.school;
}

/** "Football, 2026-27": what tells two of a school's teams apart. */
export function teamDetail(team: Pick<TeamRow, "sport" | "season">): string {
  return [sportLabel(team.sport), team.season].filter(Boolean).join(", ");
}

/** Whole days since `at` (24-hour periods, so the server and the browser agree). */
export function daysSince(at: string, now: number): number {
  return Math.max(0, Math.floor((now - Date.parse(at)) / DAY_MS));
}

/** Days old when the part is more than eight days old, else null (no warning). */
export function staleDays(part: Part, now: number): number | null {
  if (!part.has || !part.at) return null;
  const days = daysSince(part.at, now);
  return days > STALE_AFTER_DAYS ? days : null;
}

/** "Today", "Yesterday", "5 days ago", or past a month the date. */
export function updatedLabel(at: string, now: number): string {
  const days = daysSince(at, now);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days} days ago`;
  // In UTC, so the server and the browser draw the same date whatever the time zone.
  const date = new Date(at);
  const thisYear = new Date(now).getUTCFullYear() === date.getUTCFullYear();
  return date.toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", ...(thisYear ? {} : { year: "numeric" }) });
}

export type SortKey = "name" | "roster" | "stats" | "schedule" | "games" | "updated";
export type SortDir = "asc" | "desc";
export type Sort = { key: SortKey; dir: SortDir };

/** SPEC: "Sort by last updated", newest first. */
export const DEFAULT_SORT: Sort = { key: "updated", dir: "desc" };

/** The way a column sorts on its first click: names A to Z, the rest most first (Yes, more games, newest). */
export function firstDir(key: SortKey): SortDir {
  return key === "name" ? "asc" : "desc";
}

/** The next sort when a column's heading is clicked: a new column starts at its first way, the same one flips. */
export function nextSort(current: Sort, key: SortKey): Sort {
  return current.key === key ? { key, dir: current.dir === "asc" ? "desc" : "asc" } : { key, dir: firstDir(key) };
}

const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });

function compare(a: TeamRow, b: TeamRow, key: SortKey): number {
  switch (key) {
    case "name":
      return collator.compare(teamName(a), teamName(b)) || collator.compare(teamDetail(a), teamDetail(b));
    case "roster":
    case "stats":
    case "schedule":
      return Number(a[key].has) - Number(b[key].has);
    case "games":
      return a.gamesCalled - b.gamesCalled;
    case "updated":
      return Date.parse(a.updatedAt) - Date.parse(b.updatedAt);
  }
}

/** The rows in `sort`'s order. Ties fall back to newest first, then the name, so the order never jumps around. */
export function sortTeams(rows: readonly TeamRow[], sort: Sort): TeamRow[] {
  const sign = sort.dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => sign * compare(a, b, sort.key) || compare(b, a, "updated") || compare(a, b, "name") || a.id.localeCompare(b.id));
}

const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The rows whose name, mascot, sport or season has every word typed, accents and case ignored. */
export function searchTeams<T extends Pick<TeamRow, "school" | "mascot" | "sport" | "season">>(rows: readonly T[], query: string): T[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...rows];
  return rows.filter((row) => {
    const text = fold(`${teamName(row)} ${teamDetail(row)}`);
    return words.every((word) => text.includes(word));
  });
}

// ---------------------------------------------------------------------------
// The hover color. A team's own color can be pale (gold, white), which would
// vanish as text on the page, so it's darkened, keeping its hue, until it
// reads against the page at 3:1 or better (WCAG's large-text contrast).
// ---------------------------------------------------------------------------

type Rgb = [number, number, number];

function parseHex(hex: string): Rgb | null {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) return null;
  const n = Number.parseInt(match[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance([r, g, b]: Rgb): number {
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrast(a: string, b: string): number {
  const [x, y] = [parseHex(a), parseHex(b)];
  if (!x || !y) return 1;
  const [hi, lo] = [luminance(x), luminance(y)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
}

const toHex = (rgb: Rgb) => `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`;

/** The page's own background (globals.css --sc-page). */
export const PAGE_COLOR = "#f5f7fa";
const READABLE = 3;

/** The team's color, darkened just enough to read on the page; null when there is none or it isn't a color. */
export function readableColor(hex: string | null, page: string = PAGE_COLOR): string | null {
  const rgb = hex ? parseHex(hex) : null;
  if (!rgb) return null;
  for (let step = 0; step <= 20; step++) {
    const candidate = toHex(rgb.map((c) => c * (1 - step * 0.05)) as Rgb);
    if (contrast(candidate, page) >= READABLE) return candidate;
  }
  return "#000000";
}

/** The time a page is drawn at, read once on the server and handed to the browser, so both say the same "3 days ago". */
export function drawnAt(): number {
  return Date.now();
}
