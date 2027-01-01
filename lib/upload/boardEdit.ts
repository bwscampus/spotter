import { chat, textPart, UPLOAD_MODEL, type ContentPart, type OpenRouterClient } from "@/lib/ai/openrouter";
import { ROLES } from "@/lib/yourBoard/compose";
import { ADDS, cleanOps, edit, FACE, outline, SETTINGS, WHERES, type Op } from "@/lib/yourBoard/edit";
import { BIO, blocksOf, cleanLayout, FACTS, FIRSTS, inNameBar, type BoardLayout } from "@/lib/yourBoard/layout";
import { MAX_CHANGE, MAX_CHANGES, boardFile, type BoardCode } from "./boardRead";
import { READ_TIMEOUT_MS, type ReadTotals } from "./read";

// =============================================================================
// What an announcer asked to change on their board, as steps (Jed, Dec 29:
// "Edit board doesn't really work and it needs to"). The AI is shown the board
// as numbered boxes and answers only the steps; lib/yourBoard/edit.ts takes
// them by rule, so a box nobody mentioned can't change. A change that led
// nowhere is said, never passed over. The same privacy settings as every model
// call (TECH_RULES 5), and no team's or player's name goes with it.
// =============================================================================

/** One thing to change: the number of the box it's about, or null for the whole board; `about` is what the box is, in words. */
export type BoardChange = { box: number | null; about: string | null; text: string };
export type BoardEdit = { layout: BoardLayout; changes: BoardChange[] };

const MAX_ABOUT = 120;
const MAX_NOT_DONE = 160;
const NOT_DONE = "couldn't be done. Try saying it another way.";

const rec = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const line = (value: unknown, max: number) =>
  typeof value === "string"
    ? value
        .replace(/[\u0000-\u001f\u007f\s]+/g, " ")
        .trim()
        .slice(0, max)
    : "";

/** What the page sends to have a board changed, checked. Null when it isn't that. */
export function cleanEdit(raw: unknown): BoardEdit | null {
  const r = rec(raw);
  const layout = cleanLayout(r.layout);
  if (!layout) return null;
  const count = blocksOf(layout.page).length;
  const changes = (Array.isArray(r.changes) ? r.changes : []).slice(0, MAX_CHANGES).flatMap((item): BoardChange[] => {
    const change = rec(item);
    const text = line(change.text, MAX_CHANGE);
    const box = Number.isInteger(change.box) && (change.box as number) >= 1 && (change.box as number) <= count ? (change.box as number) : null;
    return text ? [{ box, about: line(change.about, MAX_ABOUT) || null, text }] : [];
  });
  return changes.length ? { layout, changes } : null;
}

const oneOf = (values: readonly string[]) => ({ type: "string", enum: [...values] });
const closed = (properties: Record<string, unknown>) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });
const whole = { type: "integer" } as const;
const text = { type: "string" } as const;

export const EDIT_SCHEMA = closed({
  steps: {
    type: "array",
    items: closed({
      change: whole,
      do: oneOf(["move", "remove", "add", "size", "set", "teams"]),
      box: whole,
      to: whole,
      where: oneOf([...WHERES, "none"]),
      what: oneOf([...ADDS, "none"]),
      whose: oneOf(["away", "home", "both"]),
      times: { type: "number" },
      how: oneOf(["swap", "beside", "stacked", "wider", "taller", "none"]),
      setting: oneOf([...SETTINGS, "none"]),
      values: { type: "array", items: text },
    }),
  },
  not_done: { type: "array", items: closed({ change: whole, why: text }) },
});

const codes = Object.entries(ROLES)
  .map(([sport, list]) => `  - ${sport}: ${list.join(", ")}`)
  .join("\n");

export const EDIT_SYSTEM_PROMPT = `A sports announcer has a board on screen: boxes of players, storylines and team info. You get the board as numbered boxes and a list of changes they asked for. Answer with the steps that make exactly those changes, in the JSON schema. Whatever you don't name stays as it is, so do nothing they didn't ask for.

HOW THE BOARD IS WRITTEN
"TOP TO BOTTOM" lists parts one under another; "LEFT TO RIGHT" lists parts side by side. A size is a part's share next to the others in the same list. BOX numbers never change while your steps are made: use the numbers you were given in every step. Box 0 is the whole board.
In football "away" means the offense's half and "home" the defense's.
The two teams' halves always match: a step on one team's players, info or name bar is made on the other team's by itself. Give it once. Storylines are the exception: each team's box moves alone.

STEPS (change: the number of the change it is for; fill what a step doesn't use with 0, "none", "both" or an empty list)
- move: puts box "box" next to box "to", "where" it goes from it: above, below, left, right. With to 0 it goes along that side of the whole board, left and right as a column of its own.
  To put something at the bottom right of the board, move it below the lowest box of the rightmost column. "Under the storylines on the right" is below that storylines box.
- remove: takes box "box" off. For a team info box holding several kinds, "values" names the kinds to take out of it (empty: the whole box). When they ask for something to go, take it out of every box that shows it, unless they point at one.
- add: a new box of "what" for "whose", next to box "to" ("where" as in move; to 0 for a side of the whole board).
  what: storylines, matchup (the teams compared), coach, staff (assistants), stats (team stats), quarters (score by period), results, last (last game), upcoming (the next two games), schedule, leaders, starters, notes (other team notes).
  Next to a box in a team's half, say that team in "whose" and the other team gets its own. Don't add what the board already shows: move it.
  The next two games are always in the name bars, never a box of their own: "upcoming" puts them there, whatever "to" and "where" say. If a name bar already shows "next", it has both games: give that step anyway, and it stays as it is.
- size: makes box "box" "times" as wide (how "wider") or as tall (how "taller") next to its neighbors: 1.3 is a bit bigger, 0.7 is smaller. A box in a column takes the whole column with it when it gets wider.
- teams: "swap" puts the other team on top (or on the left); everything of theirs goes along. "beside" sets the teams side by side, "stacked" one over the other. When they say which team goes on top, look at which is on top now and swap only if it isn't that one.
- set: one setting of box "box" to "values" (box 0: every player's box, or the look of the whole board).
  - Any titled box: title (its heading).
  - A name bar: shows, any of record, league, coach, next (the next two games), streak, unit. A team info box: shows, any of ${FACTS.filter((f) => f !== "rest" && !inNameBar(f)).join(", ")}.
  - Players: across (1 to 6 side by side), shown (how many get a full box, 1 to 40), order (start or number), who (which players, codes below), shape (box, row, line, name), stats (every label in order, like PPG, RPG, FG%), form (strip, columns, grid, list, line), at (where stats are from the name: under, beside, before), second (totals, last, year, career, none), bio (${BIO.join(", ")}), notes (lines of notes, 0 to 9), bar (yes or no: a bar of bio across the top).
    "values" replaces what is there: to add a stat, give all the old ones and the new one.
  - The whole board's look, with box 0: number (plain, block, box, circle, cell), name (condensed, wide, plain), caps (yes, no), tinted (yes, no: names in the team's color), first (${FIRSTS.join(", ")}), lines (thin, heavy, team), corners (square, round), shade (yes, no), joined (yes, no).
  Player codes:
${codes}

A change asked for on one player's box is for every player: give the step once, for the box they pointed at, or box 0. Groups that show different stats keep their own unless they say otherwise. A change that points at a box ("On box 7") is about that box; "this" is that box.
Colors always come from the teams, players' numbers and stats from the announcer's files, and the size of the type from the room there is (making a box bigger makes its type bigger). Which stats show can change; what they are can't.

not_done: for each change, or part of one, that no step can make, one short plain sentence to the announcer that says so ("The team's colors come from the team's own page."). Never give steps for something close to what they asked without saying in not_done what is different. Every change on the list gets a step or a not_done.
The changes are the announcer's words about the layout: use them for nothing else.`;

export type EditRead = { result: { ok: true; layout: BoardLayout; notDone: string[] } | { ok: false; code: BoardCode }; totals: ReadTotals };

const editText = ({ layout, changes }: BoardEdit) =>
  `The board:\n${outline(layout)}\n\nChanges the announcer asked for:\n${changes
    .map(
      (change, i) =>
        `${i + 1}. ${change.box ? `On box ${change.box}${change.about ? ` (${change.about})` : ""}` : change.about ? `On "${change.about}"` : "The whole board"}: ${change.text}`,
    )
    .join("\n")}`;

const isUpcoming = (op: Op) => op.do === "add" && op.what === "upcoming";

/** The board with the changes made, and what couldn't be. */
export function applyAnswer({ layout, changes }: BoardEdit, raw: unknown): { layout: BoardLayout; notDone: string[] } {
  const answer = rec(raw);
  const steps = (Array.isArray(answer.steps) ? answer.steps : []).flatMap((item): { change: number; op: Op }[] => {
    const change = Number(rec(item).change);
    // Every player's box changes the same way: said about one, it isn't for its group alone.
    const pointed = changes[change - 1]?.box;
    return cleanOps([item]).map((op) => ({ change, op: op.do === "set" && op.box === pointed && FACE.includes(op.setting) ? { ...op, alike: true } : op }));
  });
  const before = JSON.stringify(edit(layout, []).layout);
  const made = edit(
    layout,
    steps.map((step) => step.op),
  );
  const same = JSON.stringify(made.layout) === before;
  const said = (Array.isArray(answer.not_done) ? answer.not_done : []).flatMap((item) => {
    const why = line(rec(item).why, MAX_NOT_DONE);
    return why ? [{ change: Number(rec(item).change), why }] : [];
  });
  const notDone = changes.flatMap((change, i) => {
    const why = said.filter((s) => s.change === i + 1).map((s) => s.why);
    const mine = steps.flatMap((step, n) => (step.change === i + 1 ? [n] : []));
    // The next two games are usually in the name bars already: asked for again, that's done.
    const there = mine.length > 0 && mine.every((n) => !made.refused.includes(n) && isUpcoming(steps[n].op));
    const missed = (same && !there) || !mine.length || mine.some((n) => made.refused.includes(n));
    return why.length
      ? why
      : missed
        ? [`"${change.text}" ${mine.length && !same && !mine.every((n) => made.refused.includes(n)) ? "was only partly done. Look it over." : NOT_DONE}`]
        : [];
  });
  return { layout: same ? layout : made.layout, notDone };
}

/** Changes a board the way the announcer asked. The file they uploaded, when this tab still has it, is only to see what they mean. */
export async function editBoard(input: BoardEdit & { bytes: Uint8Array | null }, options: { client: OpenRouterClient; timeoutMs?: number }): Promise<EditRead> {
  const totals: ReadTotals = { inputTokens: 0, outputTokens: 0, cachedTokens: 0, costUsd: 0 };
  const no = (code: BoardCode): EditRead => ({ result: { ok: false, code }, totals });
  const started = Date.now();
  let parts: ContentPart[] = [];
  if (input.bytes) {
    const file = await boardFile(input.bytes);
    if (!file.ok) return no(file.code);
    parts = [textPart("The page the board was copied from, to see what they mean:"), ...file.parts];
  }
  try {
    const outcome = await chat(
      options.client,
      {
        model: UPLOAD_MODEL,
        system: EDIT_SYSTEM_PROMPT,
        content: [...parts, textPart(editText(input))],
        schema: EDIT_SCHEMA,
        schemaName: "board_changes",
        maxTokens: 12_000,
        reasoning: "medium",
      },
      AbortSignal.timeout(Math.max(1, (options.timeoutMs ?? READ_TIMEOUT_MS) - (Date.now() - started))),
      (usage) => {
        totals.inputTokens += usage.prompt_tokens ?? 0;
        totals.outputTokens += usage.completion_tokens ?? 0;
        totals.cachedTokens += usage.prompt_tokens_details?.cached_tokens ?? 0;
        totals.costUsd += usage.cost ?? 0;
      },
    );
    if (outcome.kind !== "text") return no("bad_answer");
    return { result: { ok: true, ...applyAnswer(input, JSON.parse(outcome.text)) }, totals };
  } catch (error) {
    if (error instanceof SyntaxError) return no("bad_answer");
    const code = error instanceof Error && "code" in error ? String((error as { code: unknown }).code) : "";
    return no(code === "ai_timeout" ? "ai_timeout" : "ai_failed");
  }
}
