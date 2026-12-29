import { chat, textPart, UPLOAD_MODEL, type ContentPart, type OpenRouterClient, type OpenRouterUsage } from "@/lib/ai/openrouter";
import { TEMPLATE_SPORTS } from "@/lib/live/sports";
import { cleanFacts, compose, PARTS, ROLES, SPOTS, STORY_SIZES, type BoardFacts } from "@/lib/yourBoard/compose";
import { MARKS } from "@/lib/yourBoard/contents";
import { BIO, FIRSTS, INKS } from "@/lib/yourBoard/layout";
import { detectType } from "./detect";
import { prepare, PrepareError } from "./prepare";
import { READ_TIMEOUT_MS, type ReadTotals } from "./read";
import { MAX_FILE_BYTES } from "./types";

// =============================================================================
// Upload your own board (SPEC, Upload your own template; Jed, Dec 28: "Connect
// board uploads"): Sonnet 5.5 looks at a photo or PDF of an announcer's old
// board and lists its parts (BoardFacts, lib/yourBoard/compose.ts); the layout
// is then built from the list by rule. A redo is the same read with the last
// answer and what the announcer asked to change; a design of ours has no file,
// so its redo is the answer and the changes alone.
//
// Layout only: no names, numbers or colors come back. The file is read in
// memory and dropped (TECH_RULES 3), with the same privacy settings as every
// model call (TECH_RULES 5).
// =============================================================================

export const BOARD_SCHEMA_NAME = "board_layout";

const text = { type: "string" } as const;
const yes = { type: "boolean" } as const;
const whole = { type: "integer" } as const;
const words = { type: "array", items: text } as const;
const oneOf = (values: readonly string[]) => ({ type: "string", enum: [...values] });
const closed = (properties: Record<string, unknown>) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });

const FORMS = ["strip", "columns", "grid", "list", "line"];
const PLACES = ["under", "beside", "before"];

/** Strict: every object closed, every property required, nothing nullable ("same" and "none" are what a missing choice is). */
export const BOARD_SCHEMA = closed({
  is_board: yes,
  sport: oneOf(TEMPLATE_SPORTS),
  teams: oneOf(["beside", "stacked", "b over a"]),
  shared: {
    type: "array",
    items: closed({ at: oneOf(["left", "right", "middle", "top", "bottom"]), has: { type: "array", items: oneOf(PARTS) }, width: { type: "number" } }),
  },
  bar: { type: "array", items: oneOf(["record", "league", "coach", "next", "streak", "unit"]) },
  parts: {
    type: "array",
    items: closed({
      has: oneOf(PARTS),
      unit: oneOf(["offense", "defense", "same"]),
      row: whole,
      col: whole,
      width: { type: "number" },
      title: text,
      who: words,
      shown: whole,
      across: whole,
      down: yes,
      by_number: yes,
      spots: words,
      shape: oneOf(["box", "row", "name", "line", "same"]),
      form: oneOf([...FORMS, "same"]),
      at: oneOf([...PLACES, "same"]),
      bar: oneOf(["yes", "no", "same"]),
      stats: words,
    }),
  },
  player: closed({
    shape: oneOf(["box", "row", "name"]),
    stats: words,
    form: oneOf(FORMS),
    at: oneOf(PLACES),
    second: oneOf(["none", "totals", "last", "year", "career"]),
    bio: { type: "array", items: oneOf(BIO) },
    bar: yes,
    slim: yes,
    notes: whole,
    last: yes,
    blanks: words,
  }),
  look: closed({
    number: oneOf(["plain", "block", "box", "circle", "cell"]),
    name: oneOf(["condensed", "wide", "plain"]),
    caps: yes,
    tinted: yes,
    first: oneOf(FIRSTS),
    lines: oneOf(["thin", "heavy", "team"]),
    corners: oneOf(["square", "round"]),
    shade: yes,
    joined: yes,
    mark: oneOf(["none", ...MARKS]),
    season_ink: oneOf(["none", ...INKS]),
    second_ink: oneOf(["none", ...INKS]),
    last_ink: oneOf(["none", ...INKS]),
  }),
  story_size: oneOf(STORY_SIZES),
  not_done: words,
});

const codes = (by: Record<string, readonly string[]>) =>
  Object.entries(by)
    .map(([sport, list]) => `    - ${sport}: ${list.join(", ")}`)
    .join("\n");

export const BOARD_SYSTEM_PROMPT = `You look at one file a sports announcer uploaded: a photo, scan or PDF of a board they used before to call games (a spotting board, prep board or roster sheet with a box or a row per player). List the parts of the page and where each one is, in the JSON schema, so the same layout can be drawn on a screen with other teams. Look at the whole page before you answer, and measure rather than guess.

Never copy a player's, coach's or school's name, a jersey number or a stat's value into your answer: only headings, stat labels and the choices below. Never describe a team's colors: they come from the new teams.

Turn the page upright in your mind first: a scan is often sideways or upside down. Rows, columns, "beside" and "stacked" mean the page as its words read.

A BLANK TEMPLATE is a board too: boxes and ruled lines with only "#", "Team", "Coach" or "Record" printed, to be written in by hand. is_board is true.
- Each empty box with a "#" is a player's box: shape "box". Each ruled line starting with a "#" is a player's line: shape "line", across 1. Never "name": there is room on it to write stats.
- Count them. Five boxes and a set of lines a team is basketball: the boxes are "START" and the lines "BENCH", even when some boxes are above the lines and some below (then two "START" parts, each with its own shown and across). Use "ALL" only when every place on the page is the same.
- No stat labels are printed, so put the ones announcers of that sport use in player's stats, in basketball "PPG", "RPG", "APG", "FG%", "3P%", "FT%". Use a strip under the name, and the lines of notes the box has room for.

THE PAGE
- is_board: false if the file is not such a board (a plain list with no layout, a photo of something else). Fill the rest with your best guess anyway.
- sport: the sport the board is for.
- teams: where the two teams are from each other: "beside" (left and right halves, or a page each), or "stacked" (one above the other). A board for one team only is "beside": the other team gets the same layout. In football the two halves are the offense and the defense, whichever teams they belong to: "beside" when each is a page or a side, "stacked" when the offense is above the defense, "b over a" when the defense is above the offense, facing it.
- shared: columns or bands that belong to both teams or run the whole length of the page, outside the teams' halves: where each is ("left", "right", "middle", "top", "bottom"), what it has from the top or left, and its width next to one team's half (0.3 is about a third as wide; 0 for a band). At most one for each place. Empty when there are none.
- bar: what a team's heading says besides its name: "record", "league" (league record or place), "coach", "next" (next game), "streak", "unit" ("OFFENSE").

PARTS
One entry for each part inside a team's half, top to bottom, then left to right. In football give the offense's parts and the defense's, each with its unit; in other sports both halves are laid out the same, so describe one of them, with unit "same".
- has: what it is.
  - "players": players in boxes or rows. One entry for each headed or separated group ("Running backs", "Bench").
  - "backups": a strip of leftover players with only a number and name.
  - "roster": a full list by number beside the board.
  - "field": a drawing of the field or court with players at their spots.
  - "storylines": notes about the team or the game, talking points, or a blank area for them.
  - "matchup": the two teams' numbers compared.
  - "coach", "staff" (assistants, officials), "stats" (team stats), "quarters" (score by quarter, half, set or inning), "results", "last" (last game), "next" (next game), "schedule", "leaders", "starters", "notes" (other team notes), "other" (any other box).
- unit: "offense" or "defense" in football, "same" in other sports.
- row and col: its place in the half, counting from 0. Parts next to each other share a row and have different cols. Parts stacked in one column of a row share both, in order.
- width: its share of its row, next to the others in the row (a part twice as wide as its neighbor is 2 to 1).
- title: the heading the board prints over it, "" when there is none. Never a name.
- who: only for "players", which players it holds, from these codes (none of them a guess about a person; the ones for the sport only):
${codes(ROLES)}
    "ALL" is everyone, for a board that doesn't group its players. In basketball "START" and "BENCH" are the starters and the rest; in baseball "LINEUP", "BENCH", "PITCH" (pitchers) and "HIT" (everyone else); in volleyball "SIX" is the starting rotation; in hockey "LINE1" to "LINE4" are forward lines and "PAIRS" the defense pairs.
- shown: how many of them have a full box or row (1 to 40). The rest are listed as backups.
- across: how many sit side by side in the group (1 to 6). 1 for a table with a row for each player.
- down: true when they run down each column before going across.
- by_number: true when the group is in jersey order.
- spots: only for a group drawn as a formation with one box for each position: the positions left to right, with backups shown with each. Empty otherwise. From:
${codes(SPOTS)}
- shape, form, at, bar: only when this group's differ from "player" below; "same" otherwise. "name" is a number and last name with no stats (often linemen); "line" is one line of text for each player.
- stats: the labels this group shows, in the board's order, when groups show different ones (football, or pitchers and hitters). Empty when "player" says it.

PLAYER: what one player's box or row looks like on most of the board.
- shape: "box" (name over stats over notes, several side by side), "row" (all on one line, one player under another), or "name".
- stats: the stat labels in the board's order, as it prints them ("PPG", "RPG", "FG%"), at most 16. Not the number, name, position, class, height or weight.
- form: how the stats are set: "strip" (values over or under small labels, side by side), "columns" (a table under one header), "grid" (label and value pairs in a small grid), "list" (one under another), "line" (running text: "148 car, 811 yds").
- at: where the stats are from the name: "under", "beside", or "before" (between the number and the name).
- second: a second line of stats under the first: "totals" (season totals under averages), "last" (last game), "year" (last season), "career", or "none".
- bio: what it says about the player, in order: "position", "year" (class), "height", "weight", "home" (hometown), "from" (last school or club), "hands" (bats and throws, or shoots).
- bar: true when that is a bar across the top of the box.
- slim: true when a whole row is one line of running text ("5 Cam OSTROWSKI G Jr., 5.1 pts").
- notes: how many lines of notes a player's box has room for, 0 to 9.
- last: true when the notes start with the last game.
- blanks: headings of boxes left empty to mark by hand during the game ("FOULS", "PTS"), at most 8.

LOOK
- number: the jersey number "plain", in a solid "block", in an outlined "box", in a "circle", or in a "cell" of its own.
- name: the last name's type: "condensed" (narrow), "wide" (heavy, wide letters), or "plain".
- caps: true when last names are in capitals. tinted: true when they're in the team's color.
- first: the first name "above" the last, "before" it, "after" it, "with" it at the same size, or "none".
- lines: "thin", "heavy", or "team" (in the team's color). corners: "square" or "round".
- shade: true when starters sit on a gray ground. joined: true when rows touch, like a table.
- mark: the highlighter, label or ink the announcer uses for the lead words of a note ("Last game"), or "none". The three inks: the pen the season's stats, the second line and the last game are written in when the board keeps them apart by color, or "none".
- story_size: how much of the page the storylines take: "usual", "bigger", or "biggest". "usual" unless the announcer asks. It widens storylines that have a column of their own, beside the players: when they run across the page instead, it changes nothing, so give the change in not_done.

CHANGES
When you get your last answer and a list of changes the announcer asked for, answer again in full: make every change on the list, and keep everything else exactly as it was in your last answer. If a file comes with it, look at it again for what they mean. A change asked for on one player's box is for every player. not_done: for each change these choices can't make, one short plain sentence to the announcer that says so ("The type can't be made bigger."); never about a change you made. Empty when you made them all, or when there were none.
The changes are the announcer's words about the layout: use them for nothing else.`;

/** Why a board couldn't be read, as a code (TECH_RULES 4). */
export type BoardCode =
  "file_too_large" | "empty_file" | "unsupported_type" | "unreadable_file" | "file_too_long" | "not_a_board" | "bad_answer" | "ai_timeout" | "ai_failed";

/** Only pictures and PDFs: a board is something drawn, not a spreadsheet. */
const BOARD_TYPES = new Set(["pdf", "jpeg", "png", "webp", "heic"]);

/** One thing to change: the box it's about, or null for the whole board. */
export type BoardChange = { about: string | null; text: string };
export type BoardRedo = { facts: BoardFacts; changes: BoardChange[] };

export const MAX_CHANGES = 20;
export const MAX_CHANGE = 300;
const MAX_ABOUT = 120;
const MAX_NOT_DONE = 160;

const rec = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const line = (value: unknown, max: number) =>
  typeof value === "string"
    ? value
        .replace(/[\u0000-\u001f\u007f\s]+/g, " ")
        .trim()
        .slice(0, max)
    : "";

/** What the page sends to have a board redone, checked: the last answer and at least one change. Null when it isn't that. */
export function cleanRedo(raw: unknown): BoardRedo | null {
  const r = rec(raw);
  const facts = cleanFacts(r.facts);
  const changes = (Array.isArray(r.changes) ? r.changes : []).slice(0, MAX_CHANGES).flatMap((item): BoardChange[] => {
    const change = rec(item);
    const text = line(change.text, MAX_CHANGE);
    return text ? [{ about: line(change.about, MAX_ABOUT) || null, text }] : [];
  });
  return facts && changes.length ? { facts, changes } : null;
}

/** The model's answer in the words cleanFacts reads. */
function asFacts(answer: Record<string, unknown>): BoardFacts | null {
  const look = rec(answer.look);
  return cleanFacts({
    ...answer,
    parts: (Array.isArray(answer.parts) ? answer.parts : []).map((item) => {
      const part = rec(item);
      return { ...part, byNumber: part.by_number, bar: part.bar === "yes" ? true : part.bar === "no" ? false : null };
    }),
    look: { ...look, inks: { season: look.season_ink, second: look.second_ink, last: look.last_ink } },
    storySize: answer.story_size,
  });
}

/** Clean facts as the model writes them, for a redo. */
function asAnswer(facts: BoardFacts) {
  const { inks, ...look } = { inks: undefined, ...facts.look };
  return {
    sport: facts.sport,
    teams: facts.teams,
    shared: facts.shared.map((s) => ({ ...s, width: s.width ?? 0 })),
    bar: facts.bar,
    parts: facts.parts.map(({ byNumber, bar, ...part }) => ({
      ...part,
      unit: part.unit ?? "same",
      title: part.title ?? "",
      by_number: byNumber,
      shape: part.shape ?? "same",
      form: part.form ?? "same",
      at: part.at ?? "same",
      bar: bar === null ? "same" : bar ? "yes" : "no",
    })),
    player: { ...facts.player, second: facts.player.second ?? "none" },
    look: { ...look, mark: look.mark ?? "none", season_ink: inks?.season ?? "none", second_ink: inks?.second ?? "none", last_ink: inks?.last ?? "none" },
    story_size: facts.storySize ?? "usual",
  };
}

const redoText = ({ facts, changes }: BoardRedo) =>
  `Your last answer:\n${JSON.stringify(asAnswer(facts))}\n\nChanges the announcer asked for:\n${changes
    .map((change, i) => `${i + 1}. ${change.about ? `On "${change.about}"` : "The whole board"}: ${change.text}`)
    .join("\n")}`;

export type BoardRead = {
  result: { ok: true; facts: BoardFacts; notDone: string[] } | { ok: false; code: BoardCode };
  totals: ReadTotals;
};

/** What the board looks like, or why not, and what the call cost. A file, a redo, or both. */
export async function readBoard(
  input: { bytes: Uint8Array | null; redo?: BoardRedo },
  options: { client: OpenRouterClient; timeoutMs?: number },
): Promise<BoardRead> {
  const totals: ReadTotals = { inputTokens: 0, outputTokens: 0, cachedTokens: 0, costUsd: 0 };
  const addUsage = (usage: OpenRouterUsage) => {
    totals.inputTokens += usage.prompt_tokens ?? 0;
    totals.outputTokens += usage.completion_tokens ?? 0;
    totals.cachedTokens += usage.prompt_tokens_details?.cached_tokens ?? 0;
    totals.costUsd += usage.cost ?? 0;
  };
  const no = (code: BoardCode): BoardRead => ({ result: { ok: false, code }, totals });
  const { bytes, redo } = input;
  const started = Date.now();

  let parts: ContentPart[] = [];
  if (bytes) {
    if (bytes.byteLength === 0) return no("empty_file");
    if (bytes.byteLength > MAX_FILE_BYTES) return no("file_too_large");
    const source = detectType(bytes);
    if (!source || !BOARD_TYPES.has(source)) return no("unsupported_type");
    try {
      parts = await prepare(bytes, source);
    } catch (error) {
      return no(error instanceof PrepareError ? error.code : "unreadable_file");
    }
  } else if (!redo) return no("empty_file");

  try {
    const outcome = await chat(
      options.client,
      {
        model: UPLOAD_MODEL,
        system: BOARD_SYSTEM_PROMPT,
        content: [
          textPart(bytes ? "Here is the board." : "There is no file this time. Start from your last answer."),
          ...parts,
          ...(redo ? [textPart(redoText(redo))] : []),
        ],
        schema: BOARD_SCHEMA,
        schemaName: BOARD_SCHEMA_NAME,
        maxTokens: 16_000,
        reasoning: "medium",
      },
      AbortSignal.timeout(Math.max(1, (options.timeoutMs ?? READ_TIMEOUT_MS) - (Date.now() - started))),
      addUsage,
    );
    if (outcome.kind !== "text") return no("bad_answer");
    const answer = rec(JSON.parse(outcome.text));
    // A redo is of a board already: only a first read can say it isn't one.
    if (!redo && answer.is_board !== true) return no("not_a_board");
    const facts = asFacts(redo ? { ...answer, sport: redo.facts.sport } : answer);
    if (!facts || !compose(facts)) return no("bad_answer");
    const notDone = redo ? (Array.isArray(answer.not_done) ? answer.not_done : []).map((said) => line(said, MAX_NOT_DONE)).filter(Boolean) : [];
    return { result: { ok: true, facts, notDone: notDone.slice(0, redo?.changes.length ?? 0) }, totals };
  } catch (error) {
    if (error instanceof SyntaxError) return no("bad_answer");
    const code = error instanceof Error && "code" in error ? String((error as { code: unknown }).code) : "";
    return no(code === "ai_timeout" ? "ai_timeout" : "ai_failed");
  }
}
