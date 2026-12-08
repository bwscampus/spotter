import { chat, textPart, UPLOAD_MODEL, type ContentPart, type OpenRouterClient, type OpenRouterUsage } from "@/lib/ai/openrouter";
import { cleanTemplate, TEMPLATE_SPORTS, type BoardTemplate } from "@/lib/live/template";
import { SHEET_CELLS, SHEET_FONT_KEYS } from "@/lib/live/sheet";
import { detectType } from "./detect";
import { pdfFonts } from "./pdfFonts";
import { prepare, PrepareError } from "./prepare";
import { READ_TIMEOUT_MS, type ReadTotals } from "./read";
import { MAX_FILE_BYTES } from "./types";

// =============================================================================
// Your own board (SPEC, Upload your own template; Jed, Dec 6): Sonnet 5.5
// reads a photo or PDF of an announcer's old board and says how it's laid
// out, as the small description lib/live/template.ts holds. It never reads
// colors (Jed: "StatCast should use team colors no matter what") and never
// names: only the layout comes back. The file is read in memory and dropped
// (TECH_RULES 3); the same privacy settings as every model call (TECH_RULES 5).
// =============================================================================

export const TEMPLATE_SCHEMA_NAME = "board_template";

const FONT = { type: "string", enum: [...SHEET_FONT_KEYS] } as const;

/** Strict: every object closed, every property required, nothing nullable (well under the 16-field limit). */
export const TEMPLATE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["is_board", "sport", "stats", "columns", "order", "units", "notes", "lines", "corners", "type", "density", "sheet"],
  properties: {
    is_board: { type: "boolean", description: "True when the file is an announcer's or spotter's board, prep sheet or spotting chart." },
    sport: { type: "string", enum: [...TEMPLATE_SPORTS] },
    stats: { type: "array", items: { type: "string" }, description: "The stat labels each player shows, in the board's order, at most 8." },
    columns: { type: "integer", description: "How many players sit side by side across one team's part of the board, 2 to 6." },
    order: { type: "string", enum: ["number", "position", "roster"] },
    units: { type: "boolean", description: "Football only: offense, defense and special teams in separate parts." },
    notes: { type: "string", enum: ["none", "small", "large"] },
    lines: { type: "string", enum: ["thin", "heavy"] },
    corners: { type: "string", enum: ["square", "round"] },
    type: { type: "string", enum: ["plain", "bold", "condensed"] },
    density: { type: "string", enum: ["roomy", "tight"] },
    sheet: {
      type: "object",
      additionalProperties: false,
      required: ["rows", "cells", "blanks", "stories", "sounds", "fill", "fonts"],
      properties: {
        rows: { type: "boolean" },
        cells: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["kind", "width"],
            properties: { kind: { type: "string", enum: [...SHEET_CELLS] }, width: { type: "integer" } },
          },
        },
        blanks: { type: "array", items: { type: "string" } },
        stories: { type: "string", enum: ["bottom", "side", "none"] },
        sounds: { type: "boolean" },
        fill: { type: "boolean" },
        fonts: {
          type: "object",
          additionalProperties: false,
          required: ["title", "number", "name", "notes", "stories"],
          properties: { title: FONT, number: FONT, name: FONT, notes: FONT, stories: FONT },
        },
      },
    },
  },
} as const;

export const TEMPLATE_SYSTEM_PROMPT = `You look at one file a sports announcer uploaded: a photo, scan or PDF of a board they used before to call games (a spotting board, prep board or roster sheet with a box per player). Describe how the board is laid out, in the JSON schema, so the same layout can be drawn again with new rosters.

- is_board: false if the file is not such a board (a plain roster list with no layout, a photo of something else). Fill the other fields with your best guess anyway.
- sport: the sport the board is for.
- stats: the stat labels shown for each player, left to right, top to bottom, as the board prints them ("PPG", "RPG", "FG%", "YDS", "TD"). Up to 8. Leave out the number, name, position, height, weight and grade, and any column left blank to mark by hand during the game (those go in sheet.blanks). Empty if players show no stats.
- columns: how many player boxes sit side by side in one team's part of the board (2 to 6).
- order: "number" if the boxes go in jersey order, "position" if grouped by position, "roster" otherwise.
- units: football only, true if offense, defense and special teams are in separate parts.
- notes: "small" if each player's box has a blank area or a line or two for handwritten notes, "large" if a big blank area, "none" if not.
- lines: "heavy" if the boxes are drawn with thick or dark lines, "thin" otherwise.
- corners: "round" if the boxes have rounded corners, "square" otherwise.
- type: the player names' type: "bold", "condensed" (narrow letters), or "plain".
- density: "tight" if the boxes are packed with little space, "roomy" otherwise.
- sheet: the closest copy of how it looks.
  - rows: true when each player is one full-width row of cells (a table, one player under another); false when each player is a separate box and several sit side by side.
  - cells: for a row (or the parts of a box), each cell left to right with its share of the row's width in percent: "number", "name", "position", "grade" (grade or class: Fr., Jr., 12), "height", "weight", "notes" (facts or remarks about the player, or room for them), "stats" (all stat columns and all blank tally columns together, as one cell). Only the ones the board has. The notes and stats widths matter: measure them.
  - blanks: the headings of columns left empty to mark by hand during the game (for example "Fouls", "3PTM", "FTM/FTA"), at most 4. Empty if none.
  - stories: where the board has team facts, storylines or notes about the whole team: "bottom" (under or over the players), "side" (beside them), or "none".
  - sounds: true when the large player names are spelled the way they sound ("Boo-fond-uh") rather than as real names.
  - fill: true when the jersey number sits in a filled, colored cell.
  - fonts: the closest listed typeface for the team name (title), the jersey numbers, the player names, the notes, and the team facts (stories). Different parts often use different ones. "plain" only when nothing is close. Very heavy wide letters are "archivo-black"; rounded geometric letters are "comfortaa".

Never describe colors. Never copy any names or numbers from the board.`;

/** Why a board couldn't be read, as a code (TECH_RULES 4). */
export type TemplateCode =
  "file_too_large" | "empty_file" | "unsupported_type" | "unreadable_file" | "file_too_long" | "not_a_board" | "bad_answer" | "ai_timeout" | "ai_failed";

/** Only pictures and PDFs: a board is something drawn, not a spreadsheet. */
const BOARD_TYPES = new Set(["pdf", "jpeg", "png", "webp", "heic"]);

/** The board's template, or why not, and what the call cost. */
export async function readTemplate(
  bytes: Uint8Array,
  options: { client: OpenRouterClient; timeoutMs?: number },
): Promise<{ result: { ok: true; template: BoardTemplate } | { ok: false; code: TemplateCode }; totals: ReadTotals }> {
  const totals: ReadTotals = { inputTokens: 0, outputTokens: 0, cachedTokens: 0, costUsd: 0 };
  const addUsage = (usage: OpenRouterUsage) => {
    totals.inputTokens += usage.prompt_tokens ?? 0;
    totals.outputTokens += usage.completion_tokens ?? 0;
    totals.cachedTokens += usage.prompt_tokens_details?.cached_tokens ?? 0;
    totals.costUsd += usage.cost ?? 0;
  };
  const no = (code: TemplateCode) => ({ result: { ok: false as const, code }, totals });

  if (bytes.byteLength === 0) return no("empty_file");
  if (bytes.byteLength > MAX_FILE_BYTES) return no("file_too_large");
  const source = detectType(bytes);
  if (!source || !BOARD_TYPES.has(source)) return no("unsupported_type");
  let parts: ContentPart[];
  try {
    parts = await prepare(bytes, source);
  } catch (error) {
    return no(error instanceof PrepareError ? error.code : "unreadable_file");
  }

  const fonts = source === "pdf" ? pdfFonts(bytes) : [];

  try {
    const outcome = await chat(
      options.client,
      {
        model: UPLOAD_MODEL,
        system: TEMPLATE_SYSTEM_PROMPT,
        content: [textPart(fonts.length ? `Here is the board. The typefaces in the file: ${fonts.join(", ")}.` : "Here is the board."), ...parts],
        schema: TEMPLATE_SCHEMA,
        schemaName: TEMPLATE_SCHEMA_NAME,
        maxTokens: 4_000,
        reasoning: "low",
      },
      AbortSignal.timeout(options.timeoutMs ?? READ_TIMEOUT_MS),
      addUsage,
    );
    if (outcome.kind !== "text") return no("bad_answer");
    const parsed = JSON.parse(outcome.text) as Record<string, unknown>;
    if (parsed?.is_board !== true) return no("not_a_board");
    const template = cleanTemplate(parsed);
    return template ? { result: { ok: true, template }, totals } : no("bad_answer");
  } catch (error) {
    if (error instanceof SyntaxError) return no("bad_answer");
    const code = error instanceof Error && "code" in error ? String((error as { code: unknown }).code) : "";
    return no(code === "ai_timeout" ? "ai_timeout" : "ai_failed");
  }
}
