// =============================================================================
// What Start game asks the server for (Phase 5, Jed, Dec 3): a scheduled game
// by its id, or two teams Create Game didn't schedule. Checked here, so the
// action and its tests share one reading.
// =============================================================================

import { MAX_PICKS } from "./scheduleGame";
import { setupToSave } from "./storylines/clean";
import type { StorylineSetup } from "./storylines/types";

/**
 * Create Game's choices that go with a start (Phase 5): its "Same or similar
 * names" picks and storyline setup. Absent from a start from Home or Games,
 * whose game keeps what was saved with it.
 */
export type StartChoices = { picks?: string[]; storylines?: StorylineSetup | null };

export type StartRequest = ({ game: string } | { homeId: string; awayId: string; neutral: boolean; timeZone: string }) & StartChoices;

export type StartResult = { ok: true; goTo: string } | { ok: false; message: string };

export const START_ERRORS = {
  not_found: "That game isn't in your account anymore. Open Games to pick another.",
  team_gone: "One of this game's teams was deleted. Open the game in Games to pick its teams again.",
  unreadable: "The game didn't start. Check your connection and try again.",
  // Never shown while nothing is charged (lib/plans.ts, CHARGING).
  needs_pass: "You've used your free games. Get a game pass to start this one.",
} as const;

const text = (value: unknown, max = 64) => (typeof value === "string" && value.length <= max ? value : null);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The picks and setup sent with a start, checked; null when they can't be used. */
function cleanChoices(raw: Record<string, unknown>): StartChoices | null {
  const choices: StartChoices = {};
  if (raw.picks !== undefined) {
    const picks = raw.picks;
    if (!Array.isArray(picks) || picks.length > MAX_PICKS || !picks.every((id) => typeof id === "string" && UUID.test(id))) return null;
    choices.picks = [...new Set(picks as string[])];
  }
  if (raw.storylines !== undefined) {
    const setup = setupToSave(raw.storylines);
    if (!setup) return null;
    choices.storylines = setup.setup;
  }
  return choices;
}

/** The request the page sent, or null when it isn't one. */
export function cleanStartRequest(input: unknown): StartRequest | null {
  if (typeof input !== "object" || input === null) return null;
  const raw = input as Record<string, unknown>;
  const choices = cleanChoices(raw);
  if (!choices) return null;
  const game = text(raw.game);
  if (game) return { game, ...choices };
  const homeId = text(raw.homeId);
  const awayId = text(raw.awayId);
  if (!homeId || !awayId || homeId === awayId) return null;
  return { homeId, awayId, neutral: raw.neutral === true, timeZone: text(raw.timeZone) ?? "UTC", ...choices };
}

export const liveHref = (id: string) => `/games/${encodeURIComponent(id)}/live`;
export const recapHref = (id: string) => `/games/${encodeURIComponent(id)}/recap`;
export const testBoardHref = (id: string) => `/games/${encodeURIComponent(id)}/test-board`;
/** A booth partner's own board for the host's game (SPEC, Booth Partner Invite). */
export const partnerBoardHref = (hostGameId: string) => `/games/booth/${encodeURIComponent(hostGameId)}/live`;
