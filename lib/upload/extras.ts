import { chat, textPart, UPLOAD_MODEL, type ContentPart, type OpenRouterClient, type OpenRouterUsage } from "@/lib/ai/openrouter";
import { CARD_KINDS, cleanCards, cleanExtra, MARKS, type PlayerExtra, type TeamCard } from "@/lib/yourBoard/contents";
import type { ExtraRow } from "./types";

// =============================================================================
// What a file says beyond the roster, stats and schedule (Jed, Dec 28: save the
// board's information too): hometowns, bats and throws, a player's notes and
// earlier-season lines, and the team's own boxes. It's a second read of the
// same file beside the main one (read.ts), so the roster never waits on it, is
// never cut off by it, and still comes back when it fails.
//
// The last game, the next game and the schedule aren't kept from here: they'd
// be wrong a week later, and the team's schedule says them fresh.
// =============================================================================

export const EXTRAS_SCHEMA_NAME = "upload_extras";
export const MAX_EXTRAS_TOKENS = 24_000;

const KINDS = CARD_KINDS.filter((kind) => kind !== "last" && kind !== "next" && kind !== "schedule");
const text = { type: "string" } as const;
const words = { type: "array", items: text } as const;
const closed = (properties: Record<string, unknown>) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });

/** Strict, with nothing nullable: "" is "not in the file". */
export const EXTRAS_SCHEMA = closed({
  players: {
    type: "array",
    items: closed({
      number: text,
      first: text,
      last: text,
      hometown: text,
      bats: text,
      throws: text,
      from: text,
      tag: text,
      notes: words,
      lines: { type: "array", items: closed({ label: text, text }) },
    }),
  },
  cards: {
    type: "array",
    items: closed({
      kind: { type: "string", enum: KINDS },
      title: text,
      side: { type: "string", enum: ["offense", "defense", "both"] },
      lines: words,
      cols: words,
      rows: { type: "array", items: words },
    }),
  },
});

export const EXTRAS_SYSTEM_PROMPT = `You read one file a sports announcer uploaded to prepare for a game: a roster, statistics, or a finished spotting board. Someone else is already reading its roster (names, numbers, positions, grades, heights, weights, high schools, pronunciations), this season's stats, its schedule and its storylines. You return only what those leave out, in the JSON schema. Many files have nothing else: then both lists are empty.

Copy what the file says. Never guess, calculate, reword or add anything. "" or an empty list when the file doesn't give something. Leave out anything you can't read clearly.

PLAYERS: one entry for each player the file says any of this about; leave out everyone else. Give a player once, with everything from all their boxes and pages.
- number, first, last: as printed, to tell who it is.
- hometown: as printed ("Fresno, Calif."), only when the file gives it as a hometown.
- bats, throws: as printed ("L", "R", "S"), in baseball and softball. For "B/T: L/R" bats is "L" and throws is "R". In hockey, the side they shoot is throws.
- from: the school, college or club they came from before this one, when it's printed ("Transfer from Marlow").
- tag: a few words set apart under the player's number or name ("Team captain", "4 straight 100-yard games"). "" when there's none.
- notes: the announcer's own notes about the player, one entry for each separate note, in order, in full. Not their stats line for this season, their bio line, or a note only about how to say the name.
- lines: stats that are not this season's totals or averages, each with its label as printed and its numbers as one line: "Last year", "Career", "Career highs", "vs LHP". Not this season's stats, and not a game log.

HIGHLIGHTS: when words in a note, tag or card line are highlighted, on a solid label, in colored ink or in bold, and the rest of the line isn't, write them as [[mark:words]], for example "[[yellow:Last game]] 22 carries, 131 yards". The marks are ${MARKS.join(", ")} (black, navy, maroon, forest and royal are white words on a solid label). Leave the rest as plain words.

CARDS: the headed boxes about the team, not about one player. One entry for each, in the page's order.
- kind: "coach" (the head coach: record, years, background), "staff" (assistants, officials), "stats" (team numbers or ranks), "quarters" (score by quarter, half, set, period or inning), "notes" (notes about the team), "other" (any other box). Leave out the schedule, results, the last game, the next game, players' stats leaders, storylines, rosters and depth charts.
- title: its heading as printed, "" when there's none.
- side: in football, "offense" or "defense" when the box is on that unit's page or about it; otherwise "both".
- lines: its text, one entry for each line or item. Empty for a table.
- cols and rows: for a table, its column headings (empty when there are none) and each row's cells in order. For labels with a number each ("Total yards 412"), leave cols empty and give each as a row of two cells. Never repeat a table in lines.`;

type Json = Record<string, unknown>;
const rec = (value: unknown): Json => (typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Json) : {});
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const field = (value: unknown, max: number): string | null =>
  typeof value === "string" || typeof value === "number"
    ? String(value)
        .replace(/[\u0000-\u001f\u007f\s]+/g, " ")
        .trim()
        .slice(0, max)
        .trim() || null
    : null;

const MAX_PLAYERS = 250;
/** The columns' own caps (0062). */
export const MAX_HOMETOWN = 80;
export const MAX_HAND = 12;

/** Players' extras, checked: from the model (flat) or sent back by the browser (with `extra` made). Someone with nothing is dropped. */
export function cleanExtraRows(raw: unknown): ExtraRow[] {
  return list(raw)
    .slice(0, MAX_PLAYERS)
    .flatMap((item): ExtraRow[] => {
      const r = rec(item);
      const row: ExtraRow = {
        number: field(r.number, 12),
        first: field(r.first, 80),
        last: field(r.last, 80),
        hometown: field(r.hometown, MAX_HOMETOWN),
        bats: field(r.bats, MAX_HAND),
        throws: field(r.throws, MAX_HAND),
        extra: cleanExtra(r.extra ?? r),
      };
      const whose = row.number !== null || row.last !== null;
      return whose && (row.hometown || row.bats || row.throws || row.extra) ? [row] : [];
    });
}

/** The team's boxes, checked, without the ones that go stale. */
export function cleanTeamCards(raw: unknown): TeamCard[] {
  return cleanCards(
    list(raw).map((item) => {
      const card = rec(item);
      return "table" in card ? card : { ...card, table: { cols: card.cols, rows: card.rows } };
    }),
  ).filter((card) => (KINDS as readonly string[]).includes(card.kind));
}

/** One player's extras from two files: every note and line, the first tag and school. */
export const joinExtras = (a: PlayerExtra | null, b: PlayerExtra | null): PlayerExtra | null =>
  a && b ? cleanExtra({ tag: a.tag ?? b.tag, notes: [...a.notes, ...b.notes], lines: [...a.lines, ...b.lines], from: a.from ?? b.from }) : (a ?? b);

export type Extras = { extras: ExtraRow[]; cards: TeamCard[] };

/** Reads them, or null when it didn't work: the file's roster and stats are kept either way. */
export async function readExtras(
  client: OpenRouterClient,
  intro: string,
  parts: ContentPart[],
  signal: AbortSignal,
  addUsage: (usage: OpenRouterUsage) => void,
): Promise<Extras | null> {
  try {
    const outcome = await chat(
      client,
      {
        model: UPLOAD_MODEL,
        system: EXTRAS_SYSTEM_PROMPT,
        content: [textPart(intro), ...parts],
        schema: EXTRAS_SCHEMA,
        schemaName: EXTRAS_SCHEMA_NAME,
        maxTokens: MAX_EXTRAS_TOKENS,
        reasoning: "low",
      },
      signal,
      addUsage,
    );
    if (outcome.kind !== "text") return null;
    const answer = rec(JSON.parse(outcome.text));
    return { extras: cleanExtraRows(answer.players), cards: cleanTeamCards(answer.cards) };
  } catch {
    return null;
  }
}
