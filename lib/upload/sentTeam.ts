import { isSport, type Sport } from "@/lib/rosters/types";

// =============================================================================
// The team an upload is for, sent by the browser beside a stats sheet or a
// schedule (build phase 7b). The new upload reads every file before anything
// is saved, so the roster a stats sheet is matched against is the review
// table's, not a saved team's. It is the announcer's own data, matched in the
// browser anyway: the model only uses it to spell names the way the roster
// does. Checked here, field by field, before it goes near a prompt.
// =============================================================================

/** TUNING: the same caps save_roster keeps. */
export const MAX_SENT_PLAYERS = 300;
const MAX_NAME_CHARS = 80;
const MAX_JERSEY_CHARS = 8;
const MAX_KEY_CHARS = 40;

export interface SentPlayer {
  /** The review row's own key, so the browser knows which row a stats line is for. */
  key: string;
  jersey: string | null;
  first_name: string | null;
  last_name: string;
}

export interface SentTeam {
  school: string;
  mascot: string | null;
  sport: Sport;
  season: string | null;
  players: SentPlayer[];
}

/** The form field it travels in, as JSON. */
export const SENT_TEAM_FIELD = "team";

const isObj = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

function text(value: unknown, max: number): string | null | undefined {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string" || [...value].length > max) return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** The sent team, or null when any part of it isn't what the upload sends. */
export function readSentTeam(raw: unknown): SentTeam | null {
  let value: unknown = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!isObj(value) || !isSport(value.sport) || !Array.isArray(value.players) || value.players.length > MAX_SENT_PLAYERS) return null;
  const school = text(value.school, MAX_NAME_CHARS);
  const mascot = text(value.mascot, MAX_NAME_CHARS);
  const season = text(value.season, MAX_NAME_CHARS);
  if (!school || mascot === undefined || season === undefined) return null;

  const players: SentPlayer[] = [];
  for (const entry of value.players) {
    if (!isObj(entry)) return null;
    const key = text(entry.key, MAX_KEY_CHARS);
    const jersey = text(entry.jersey, MAX_JERSEY_CHARS);
    const first = text(entry.first_name, MAX_NAME_CHARS);
    const last = text(entry.last_name, MAX_NAME_CHARS);
    if (!key || jersey === undefined || first === undefined || !last) return null;
    players.push({ key, jersey, first_name: first, last_name: last });
  }
  return { school, mascot, sport: value.sport, season, players };
}
