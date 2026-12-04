// =============================================================================
// What Start game asks the server for (Phase 5, Jed, Dec 3): a scheduled game
// by its id, or two teams Create Game didn't schedule. Checked here, so the
// action and its tests share one reading.
// =============================================================================

export type StartRequest = { game: string } | { homeId: string; awayId: string; neutral: boolean; timeZone: string };

export type StartResult = { ok: true; goTo: string } | { ok: false; message: string };

export const START_ERRORS = {
  not_found: "That game isn't in your account anymore. Open Games to pick another.",
  team_gone: "One of this game's teams was deleted. Open the game in Games to pick its teams again.",
  unreadable: "The game didn't start. Check your connection and try again.",
} as const;

const text = (value: unknown, max = 64) => (typeof value === "string" && value.length <= max ? value : null);

/** The request the page sent, or null when it isn't one. */
export function cleanStartRequest(input: unknown): StartRequest | null {
  if (typeof input !== "object" || input === null) return null;
  const raw = input as Record<string, unknown>;
  const game = text(raw.game);
  if (game) return { game };
  const homeId = text(raw.homeId);
  const awayId = text(raw.awayId);
  if (!homeId || !awayId || homeId === awayId) return null;
  return { homeId, awayId, neutral: raw.neutral === true, timeZone: text(raw.timeZone) ?? "UTC" };
}

export const liveHref = (id: string) => `/games/${encodeURIComponent(id)}/live`;
export const recapHref = (id: string) => `/games/${encodeURIComponent(id)}/recap`;
export const micCheckHref = (id: string) => `/games/${encodeURIComponent(id)}/mic-check`;
