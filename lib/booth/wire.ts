// =============================================================================
// What the booth relay carries between the laptops in one game (SPEC, Booth
// Partner Invite; Jed, Dec 6). Player ids, the short ids of what went gray, and the
// names of the people in the booth, never anything said, and never anything stored: the relay keeps nothing (TECH_RULES, Also
// binding). Shared by the server (lib/server/booth/bus.ts) and the live screen.
// =============================================================================

/** The short ids of what went gray (lib/live/said/items.ts): 11 letters and digits each laptop works out itself, never any words. */
const ITEM_ID = /^[0-9a-z]{11}$/;
/** A whole game's storylines, stats and facts said out loud are far fewer. It also keeps one message under what the relay can pass on. */
export const MAX_SAID = 400;

/** A list of items' ids, or null when anything else is in it. Read on the server before it's passed on, and again by each laptop. */
export function readItemIds(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > MAX_SAID) return null;
  return value.every((id): id is string => typeof id === "string" && ITEM_ID.test(id)) ? [...new Set(value)] : null;
}

export type BoothMessage =
  /** On connecting: who else in the booth is here now, and which of them have their mic on. */
  | { type: "hello"; here: string[]; on: string[] }
  /** A tile another laptop opened, by tap or by voice; `by` is that person's name. */
  | { type: "open"; playerId: string; by: string }
  | { type: "joined"; name: string }
  | { type: "left"; name: string }
  /** Someone turned their mic on or off (Jed, Dec 30: the board says what each mic is really doing). */
  | { type: "mic"; name: string; on: boolean }
  /**
   * What an announcer said out loud, by short id, to go gray on the other boards too (Jed, Jan 1). `past`: everything said so far,
   * for a laptop that just connected. `ask`: and it wants the others' lists back. Never what was clicked.
   */
  | { type: "said"; ids: string[]; past: boolean; ask: boolean }
  /** The host ended the game (or deleted it). */
  | { type: "ended"; by: string }
  /** The host removed this partner. */
  | { type: "removed"; by: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const names = (value: unknown): value is string[] => Array.isArray(value) && value.every(text);
const text = (value: unknown) => typeof value === "string" && value.length > 0 && value.length <= 200;

/** One message off the wire, or null when it isn't one of ours. */
export function readBoothMessage(data: string): BoothMessage | null {
  let value: Record<string, unknown>;
  try {
    value = JSON.parse(data) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!value || typeof value !== "object") return null;
  switch (value.type) {
    case "hello":
      return names(value.here) ? { type: "hello", here: value.here, on: names(value.on) ? value.on : [] } : null;
    case "open":
      return typeof value.playerId === "string" && UUID.test(value.playerId) && text(value.by)
        ? { type: "open", playerId: value.playerId, by: value.by as string }
        : null;
    case "joined":
    case "left":
      return text(value.name) ? { type: value.type, name: value.name as string } : null;
    case "mic":
      return text(value.name) && typeof value.on === "boolean" ? { type: "mic", name: value.name as string, on: value.on } : null;
    case "said": {
      const ids = readItemIds(value.ids);
      return ids ? { type: "said", ids, past: value.past === true, ask: value.ask === true } : null;
    }
    case "ended":
    case "removed":
      return text(value.by) ? { type: value.type, by: value.by as string } : null;
    default:
      return null;
  }
}

/** How a person in the booth is named when they gave no name. */
export const nameOr = (name: string | null | undefined, fallback: string) => name?.trim() || fallback;
