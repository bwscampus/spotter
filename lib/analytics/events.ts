import { SPORTS } from "@/lib/rosters/types";

// =============================================================================
// The analytics vocabulary and its privacy filter (SPEC, Usage Analytics; Dec 6),
// shared by the browser queue (lib/analytics/track.ts), the route that takes its
// batches (app/api/events/route.ts) and the server's own recording
// (lib/server/repo/events.ts). Every event goes through the same filter, so the
// rule holds even for a request that didn't come from StatCast's own code.
//
// PRIVACY (TECH_RULES rule 4): codes and counts only. Never a player's name, a
// jersey, a heard word, a transcript, or anything read from a file. A string
// prop is kept only when it is one of the values declared for that event and
// key in ENUM_PROPS: a surname in lowercase looks like a code, so a length or
// pattern check alone couldn't tell them apart.
//
// The check on app_events.name (newest: 0055) lists exactly EVENT_NAMES;
// test/analyticsEvents.test.ts keeps them equal.
// =============================================================================

/** The spec's events, in funnel order. */
export const EVENT_NAMES = [
  "home_viewed",
  "demo_tried",
  "send_to_laptop_clicked",
  "signup_started",
  "signup_completed",
  "onboarding_screen_completed",
  "how_heard_answered",
  "roster_uploaded",
  "board_built",
  "board_edited",
  "game_created",
  "game_scheduled",
  "reminder_email_sent",
  "mic_prompt_result",
  "test_board_opened",
  "game_started",
  "tile_opened",
  "tile_closed_fast",
  "game_ended",
  "recap_viewed",
  "pronunciation_fixed",
  "board_printed",
  "partner_invited",
  "partner_joined",
  "second_game_started",
  "partner_created_own_game",
  "join_viewed",
  "code_entered",
  "code_redeemed",
] as const;

export type EventName = (typeof EVENT_NAMES)[number];

/** The events a visitor who isn't signed in sends: recorded with no account (0055). */
export const VISITOR_EVENTS = [
  "home_viewed",
  "demo_tried",
  "send_to_laptop_clicked",
  "signup_started",
  "join_viewed",
  "code_entered",
] as const satisfies readonly EventName[];

/**
 * The events the browser may send. Everything else is recorded by the server where the
 * action happens. tile_opened and tile_closed_fast are the server's too: End game records
 * them once, with the game's counts, so the live board sends nothing while it's live
 * (TECH_RULES 1; Claude's call, Dec 6).
 */
export const BROWSER_EVENTS = ["home_viewed", "demo_tried", "send_to_laptop_clicked", "signup_started", "join_viewed", "mic_prompt_result", "board_printed"] as const satisfies readonly EventName[];

/** The string values each event may carry, by prop key. Numbers and booleans need no entry. */
export const ENUM_PROPS: Partial<Record<EventName, Record<string, readonly string[]>>> = {
  home_viewed: { device: ["phone", "laptop"], source: ["direct", "search", "social", "ai", "link", "campaign"] },
  signup_started: { method: ["google", "email"] },
  signup_completed: { method: ["google", "email"] },
  onboarding_screen_completed: { screen: ["about", "how_heard", "practice", "roster"] },
  how_heard_answered: { heard: ["announcer", "search", "ai", "social", "other", "skipped"] },
  roster_uploaded: { sport: SPORTS },
  board_built: { sport: SPORTS },
  board_edited: { how: ["edit", "add", "remove"] },
  game_created: { sport: SPORTS },
  game_scheduled: { sport: SPORTS },
  reminder_email_sent: { kind: ["day_before", "pre_game", "recap", "tip", "season"] },
  mic_prompt_result: { result: ["granted", "dismissed", "blocked"] },
  game_started: { sport: SPORTS, how: ["scheduled", "spot"] },
  tile_opened: { how: ["voice", "tap", "partner"] },
  board_printed: { kind: ["mine", "classic", "partner"], size: ["tabloid", "letter"] },
  pronunciation_fixed: { how: ["teach", "typed"] },
  partner_invited: { how: ["copy", "email"] },
};

/** A string longer than this is prose or a name, not a code. */
const MAX_STRING_LENGTH = 40;
/** Keys are snake_case codes of at most this many characters. */
const KEY_PATTERN = /^[a-z][a-z0-9_]{0,39}$/;
/** Events accepted in one request. */
export const MAX_EVENTS_PER_REQUEST = 50;
/** Events kept from one request by a visitor who isn't signed in: a page sends a few at most, so a script can't fill the day's visitor cap (0055) in minutes. */
export const MAX_VISITOR_EVENTS_PER_REQUEST = 8;
/** A browser's clock further off than this is replaced with the server's. */
const MAX_PAST_MS = 24 * 60 * 60 * 1000;
const MAX_FUTURE_MS = 5 * 60 * 1000;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type PropValue = number | boolean | string;
export type SafeProps = Record<string, PropValue>;
/** What a caller may hand in. Anything that doesn't fit is dropped, not refused. */
export type EventProps = Record<string, PropValue | null | undefined>;

const SEARCH_HOSTS = /(^|\.)(google|bing|duckduckgo|yahoo|ecosia|brave|startpage|yandex|baidu)\./;
const SOCIAL_HOSTS =
  /(^|\.)(facebook|fb|instagram|tiktok|twitter|x|t|threads|linkedin|lnkd|reddit|youtube|youtu|pinterest|snapchat|nextdoor)\.(com|co|net|be|in|it)$/;
// Checked before search and social: Gemini and Copilot live on Google's and Microsoft's own domains.
const AI_HOSTS = /(^|\.)((chatgpt|openai|claude|perplexity|gemini|copilot|you|phind)\.(com|ai)|gemini\.google\.com|copilot\.microsoft\.com)$/;

/**
 * Where a visit came from, as one code (home_viewed's source): a campaign link (utm_source on
 * the address), a search engine, a social site, an AI assistant, another site, or nothing
 * (typed, a bookmark, an email app). Only the code is kept, never the address.
 */
export function visitSource(referrer: string, search: string, ownHost: string): "direct" | "search" | "social" | "ai" | "link" | "campaign" {
  if (new URLSearchParams(search).has("utm_source")) return "campaign";
  let host: string;
  try {
    host = new URL(referrer).hostname.toLowerCase();
  } catch {
    return "direct";
  }
  if (!host || host === ownHost.toLowerCase()) return "direct";
  if (AI_HOSTS.test(host)) return "ai";
  if (SEARCH_HOSTS.test(host)) return "search";
  if (SOCIAL_HOSTS.test(host)) return "social";
  return "link";
}

export function isEventName(value: unknown): value is EventName {
  return typeof value === "string" && (EVENT_NAMES as readonly string[]).includes(value);
}

export function isBrowserEvent(value: unknown): value is (typeof BROWSER_EVENTS)[number] {
  return typeof value === "string" && (BROWSER_EVENTS as readonly string[]).includes(value);
}

export const isVisitorEvent = (name: EventName) => (VISITOR_EVENTS as readonly string[]).includes(name);

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

/** Keeps finite numbers, booleans, and declared codes. Drops everything else: free text, objects, unknown keys. */
export function sanitizeProps(name: EventName, props: unknown): SafeProps {
  const safe: SafeProps = {};
  if (!props || typeof props !== "object" || Array.isArray(props)) return safe;
  const enums = ENUM_PROPS[name] ?? {};
  for (const [key, value] of Object.entries(props as Record<string, unknown>).slice(0, 12)) {
    if (!KEY_PATTERN.test(key)) continue;
    if (typeof value === "number" && Number.isFinite(value)) safe[key] = Math.round(value * 1000) / 1000;
    else if (typeof value === "boolean") safe[key] = value;
    else if (typeof value === "string" && value.length <= MAX_STRING_LENGTH && enums[key]?.includes(value)) safe[key] = value;
  }
  return safe;
}

/** One event as the browser sends it. */
export type WireEvent = { name: EventName; at: string; game_id: string | null; props: SafeProps };
/** One request to POST /api/events. */
export type WireBatch = { session_id: string; events: WireEvent[] };

function clampTime(value: unknown, now: Date): string {
  const at = typeof value === "string" ? Date.parse(value) : NaN;
  if (!Number.isFinite(at) || at < now.getTime() - MAX_PAST_MS || at > now.getTime() + MAX_FUTURE_MS) return now.toISOString();
  return new Date(at).toISOString();
}

/**
 * Checks a body that claims to be a WireBatch: null when it's unusable as a whole, otherwise
 * the events the browser may send, re-filtered. `signedIn` false keeps only the visitor events.
 */
export function parseBatch(body: unknown, now: Date, signedIn: boolean): { sessionId: string; events: WireEvent[] } | null {
  if (!body || typeof body !== "object") return null;
  const raw = body as Record<string, unknown>;
  if (!isUuid(raw.session_id) || !Array.isArray(raw.events)) return null;
  const events: WireEvent[] = [];
  for (const entry of raw.events.slice(0, signedIn ? MAX_EVENTS_PER_REQUEST : MAX_VISITOR_EVENTS_PER_REQUEST)) {
    if (!entry || typeof entry !== "object") continue;
    const event = entry as Record<string, unknown>;
    if (!isBrowserEvent(event.name)) continue;
    if (!signedIn && !isVisitorEvent(event.name)) continue;
    events.push({
      name: event.name,
      at: clampTime(event.at, now),
      game_id: signedIn && isUuid(event.game_id) ? event.game_id.toLowerCase() : null,
      props: sanitizeProps(event.name, event.props),
    });
  }
  return { sessionId: raw.session_id.toLowerCase(), events };
}

/**
 * Hosts whose events are dropped: a development machine however it's spelled. A week of
 * building looks exactly like a very busy announcer, which is worse than no data.
 */
export function isLocalHost(host: string | null | undefined): boolean {
  if (!host) return false;
  let name = host.trim().toLowerCase();
  const bracket = name.indexOf("]");
  if (name.startsWith("[") && bracket > 0) name = name.slice(1, bracket);
  else if ((name.match(/:/g) ?? []).length === 1) name = name.replace(/:\d+$/, "");
  if (["localhost", "127.0.0.1", "::1", "0.0.0.0"].includes(name)) return true;
  return [".local", ".localhost", ".test"].some((suffix) => name.endsWith(suffix));
}
