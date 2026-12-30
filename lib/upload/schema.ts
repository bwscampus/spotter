// =============================================================================
// The one answer shape for every file: what kinds it holds, the team it's
// about, and the roster, stats and schedule in it (each empty when absent).
// Strict structured output: every object closed, every property required. A
// nullable enum is written as anyOf, because an enum with type
// ["string","null"] is refused (DEV_NOTES). Anthropic allows at most 16
// nullable or union fields in a schema, so plain text fields are strings with
// "" for "not in the file" (normalize.ts turns "" back into null), and only
// the jersey number, the stat cells and the enums can be null.
// =============================================================================

import { SPORTS } from "@/lib/onboarding";

const SPORT_CODES = SPORTS.map((sport) => sport.code);
const text = { type: "string" };
const maybeText = { type: ["string", "null"] };
const maybeEnum = (values: string[]) => ({ anyOf: [{ type: "string", enum: values }, { type: "null" }] });

function closed(properties: Record<string, unknown>) {
  return { type: "object", additionalProperties: false, required: Object.keys(properties), properties };
}

export const UPLOAD_SCHEMA_NAME = "upload_read";

export const UPLOAD_SCHEMA = closed({
  kinds: { type: "array", items: { type: "string", enum: ["roster", "stats", "schedule"] } },
  looks_like: text,
  team: closed({
    school: text,
    mascot: text,
    level: maybeEnum(["varsity", "jv", "freshman", "other"]),
    sport: text,
    sport_code: maybeEnum(SPORT_CODES),
    season: text,
    color: text,
    coach: text,
    storylines: { type: "array", items: text },
  }),
  other_teams: { type: "array", items: closed({ school: text, mascot: text, level: maybeEnum(["varsity", "jv", "freshman", "other"]), color: text }) },
  players: {
    type: "array",
    items: closed({
      team: { type: "integer" },
      number: maybeText,
      first: text,
      last: text,
      position: text,
      grade: text,
      height: text,
      weight: text,
      pronunciation: text,
      high_school: text,
      unsure: { type: "boolean" },
    }),
  },
  stats: {
    type: "array",
    items: closed({
      team: { type: "integer" },
      name: text,
      scope: { type: "string", enum: ["season", "career", "game"] },
      columns: { type: "array", items: text },
      rows: {
        type: "array",
        items: closed({
          number: text,
          first: text,
          last: text,
          date: text,
          opponent: text,
          values: { type: "array", items: maybeText },
        }),
      },
    }),
  },
  schedule: {
    type: "array",
    items: closed({
      date: text,
      opponent: text,
      score: text,
      site: maybeEnum(["home", "away", "neutral"]),
      league: { type: ["boolean", "null"] },
    }),
  },
});
