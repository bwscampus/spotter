// =============================================================================
// What Create Game's Schedule sends (SPEC, Create Game; Jed, Dec 2), checked
// before anything is saved: two different team ids, the neutral-site mark, the
// start time as an instant, the browser's time zone, the "Same or similar
// names" picks (player ids), and the storyline setup (Phase 5). Plain
// functions, tested without a server.
// =============================================================================

import { setupToSave } from "./storylines/clean";
import type { StorylineSetup } from "./storylines/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** How far ahead a game may be scheduled: well past a season. */
export const MAX_DAYS_AHEAD = 400;
/** A start this close to now still counts as not passed (clocks differ, and the form took a moment). */
export const PAST_GRACE_MS = 5 * 60 * 1000;
/** Picks: one per same-name group; a roster has far fewer groups than this. */
export const MAX_PICKS = 100;

export const SCHEDULE_ERRORS = {
  unreadable: "That didn't save. Try again in a moment.",
  past: "Pick a start time that hasn't passed.",
  far: "Pick a start time within the next year.",
} as const;

export interface ScheduleRequest {
  homeId: string;
  awayId: string;
  neutral: boolean;
  startsAt: Date;
  timeZone: string;
  picks: string[];
  /** The announcer's storyline choices, null for none; undefined when not sent (an edit keeps the saved ones). */
  storylines?: StorylineSetup | null;
}

/** True for an IANA zone this runtime knows ("America/Chicago"). */
export function isTimeZone(value: string): boolean {
  if (!value || value.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** The start's calendar date where the announcer is: "2026-12-04". */
export function localDate(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

export function cleanSchedule(body: unknown, now: number): { ok: true; game: ScheduleRequest } | { ok: false; code: keyof typeof SCHEDULE_ERRORS } {
  if (typeof body !== "object" || body === null) return { ok: false, code: "unreadable" };
  const { homeId, awayId, neutral, startsAt, timeZone, picks, storylines } = body as Record<string, unknown>;
  if (typeof homeId !== "string" || typeof awayId !== "string" || !UUID.test(homeId) || !UUID.test(awayId) || homeId === awayId) {
    return { ok: false, code: "unreadable" };
  }
  if (typeof neutral !== "boolean" || typeof timeZone !== "string" || !isTimeZone(timeZone)) return { ok: false, code: "unreadable" };
  if (typeof startsAt !== "string") return { ok: false, code: "unreadable" };
  const at = new Date(startsAt);
  if (Number.isNaN(at.getTime())) return { ok: false, code: "unreadable" };
  if (at.getTime() < now - PAST_GRACE_MS) return { ok: false, code: "past" };
  if (at.getTime() > now + MAX_DAYS_AHEAD * 24 * 60 * 60 * 1000) return { ok: false, code: "far" };
  const list = picks ?? [];
  if (!Array.isArray(list) || list.length > MAX_PICKS || !list.every((id) => typeof id === "string" && UUID.test(id))) {
    return { ok: false, code: "unreadable" };
  }
  const setup = storylines === undefined ? undefined : setupToSave(storylines);
  if (setup === null) return { ok: false, code: "unreadable" };
  return {
    ok: true,
    game: { homeId, awayId, neutral, startsAt: at, timeZone, picks: [...new Set(list as string[])], ...(setup ? { storylines: setup.setup } : {}) },
  };
}
