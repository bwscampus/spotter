import { asks, fit, type Fit, type Tall, type Zone } from "@/lib/yourBoard/fit";
import { NOTE_H, dress, sayLines, storyColumns, type Size } from "@/lib/yourBoard/plan";

// =============================================================================
// Puts an uploaded board's pieces in their places, whoever is open, with no
// scrolling (Jed, Dec 23 and 26). The board's writer runs it after every open
// and close, voice's included, so it's on the voice path (TECH_RULES rule 1):
// what React drew is read once per width and kept, lib/yourBoard/fit.ts does
// the sums, and the answers are written as styles. No React render, nothing
// awaited or stored, and nothing animates.
//
// A team's newest open player is full size; one opened before them keeps their
// numbers and lets the notes go (data-older). When that's still too much the
// newest is drawn tighter (data-squeeze), and only then is the board drawn
// smaller.
// =============================================================================

export type Kept = { zone: Zone; sizes: ReadonlyMap<string, Size> };
const kept = new WeakMap<HTMLElement, Kept>();
/** `parts`: each storyline with and without its support line. `ends`: where a box of team info can stop without cutting a row. `tight`: how its table is set to fit its width. */
type Sized = Tall & { parts?: [full: number, short: number][]; ends?: number[]; tight?: string };
const measured = new WeakMap<HTMLElement, Map<string, Sized>>();

/** The board React just drew: its zones, and a fresh start for what's measured. */
export function keepBoard(stage: HTMLElement, board: Kept) {
  kept.set(stage, board);
  measured.delete(stage);
}
/** Type measured in a stand-in font is measured again. */
export const forget = (stage: HTMLElement) => void measured.delete(stage);

/** The least a part is read at: a heading and three rows, a short diamond. A box of team info says its own (data-least). */
const LEAST: Record<string, number> = { matchup: 119, list: 120, field: 150 };
const SQUEEZES = ["1", "2"];
/** How a table too wide for its box is set, one after another until it fits (yours.css). */
const TIGHTS = ["1", "2", "3"];
const px = (n: number) => `${Math.round(n * 100) / 100}px`;

export function arrangeYours(root: HTMLElement) {
  const stages = root.matches("[data-yours]") ? [root] : [...root.querySelectorAll<HTMLElement>("[data-yours]")];
  for (const stage of stages) arrangeOne(stage);
}

function arrangeOne(stage: HTMLElement) {
  const board = kept.get(stage);
  const [width, height] = [stage.clientWidth, stage.clientHeight];
  if (!board || !width || !height) return;
  const items = new Map([...stage.querySelectorAll<HTMLElement>("[data-yb]")].map((el) => [el.dataset.yb!, el]));
  const up = [...items.values()].filter((el) => el.hasAttribute("data-open")).sort((a, b) => Number(a.dataset.turn) - Number(b.dataset.turn));
  const open = up.map((el) => ({ id: el.dataset.yb!, side: el.dataset.team! }));
  up.forEach((el, i) => {
    el.toggleAttribute(
      "data-older",
      open.slice(i + 1).some((o) => o.side === open[i].side),
    );
    el.removeAttribute("data-squeeze");
  });
  const cache = measured.get(stage) ?? measured.set(stage, new Map()).get(stage)!;

  const work = (): Fit => {
    let wanted = asks(board.zone, { open }, width);
    for (let round = 0; ; round++) {
      measure(items, wanted, cache);
      const missing: [string, number][] = [];
      const made = fit(board.zone, {
        width,
        height,
        open,
        tall: (id, w) => {
          const known = cache.get(keyOf(items.get(id), id, w));
          if (known) return known;
          missing.push([id, w]);
          return { full: 120, least: 44 };
        },
      });
      if (!missing.length || round > 3) return made;
      wanted = missing;
    }
  };

  let made = work();
  for (const squeeze of SQUEEZES) {
    if (made.zoom === 1 || !up.length) break;
    for (const el of up) if (!el.hasAttribute("data-older")) el.setAttribute("data-squeeze", squeeze);
    made = work();
  }
  for (let round = 0; ; round++) {
    // A box in a spare spot among the players takes the height it's given, so nothing has asked where its rows end.
    measure(
      items,
      [...made.boxes].flatMap(([id, { w }]): [string, number][] => (items.has(id) && isInfo(items.get(id)!) ? [[id, w]] : [])),
      cache,
    );
    write(stage, items, made, board.sizes, cache);
    if (made.zoom === 1 || round > 1 || !outgrown(items, made, cache)) return;
    made = work();
  }
}

/**
 * Letters don't always shrink as evenly as boxes do (Safari), so a heading measured at full size can take another line once
 * the board is drawn smaller. Its real height is kept for the next arranging. True when one did.
 */
function outgrown(items: ReadonlyMap<string, HTMLElement>, { boxes }: Fit, cache: Map<string, Sized>): boolean {
  const taller = [...items].flatMap(([id, el]): [string, number][] => {
    const box = boxes.get(id);
    if (!box || el.dataset.is !== "team" || el.scrollHeight <= el.offsetHeight + 1) return [];
    // Its lines are centered, so some of what doesn't fit is above it, where scrollHeight doesn't count.
    const { height } = el.style;
    el.style.height = "auto";
    const full = el.offsetHeight + 1;
    el.style.height = height;
    return [[keyOf(el, id, box.w), full]];
  });
  for (const [key, full] of taller) cache.set(key, { full, least: full });
  return taller.length > 0;
}

const keyOf = (el: HTMLElement | undefined, id: string, width: number) =>
  `${id}@${Math.round(width * 2)}${el?.hasAttribute("data-older") ? "o" : ""}${el?.dataset.squeeze ?? ""}`;

/** Every height not known yet, in as few layouts as it takes: all the widths are written, then everything is read. */
function measure(items: ReadonlyMap<string, HTMLElement>, wanted: readonly [string, number][], cache: Map<string, Sized>) {
  let left = wanted.filter(([id, w]) => items.has(id) && !cache.has(keyOf(items.get(id), id, w)));
  while (left.length) {
    const now = new Map<string, number>();
    const later: [string, number][] = [];
    for (const [id, w] of left) {
      if (now.has(id)) {
        if (now.get(id) !== w) later.push([id, w]);
      } else now.set(id, w);
    }
    for (const [id, w] of now) {
      const el = items.get(id)!;
      el.style.display = "";
      el.style.width = px(w);
      el.style.height = "auto";
      el.removeAttribute("data-dropped");
      el.removeAttribute("data-more");
      el.style.removeProperty("--show");
      if (isInfo(el)) delete el.dataset.tight;
      if (el.dataset.is === "stories") for (const li of el.querySelectorAll("[data-story]")) li.removeAttribute("data-brief");
    }
    let wide = [...now.keys()].map((id) => items.get(id)!).filter((el) => isInfo(el) && tooWide(el));
    for (const tight of TIGHTS) {
      if (!wide.length) break;
      for (const el of wide) el.dataset.tight = tight;
      wide = wide.filter(tooWide);
    }
    const stories: { key: string; el: HTMLElement; full: number; each: number[] }[] = [];
    const infos: { key: string; el: HTMLElement; full: number }[] = [];
    for (const [id, w] of now) {
      const el = items.get(id)!;
      const full = Math.ceil(el.offsetHeight);
      const key = keyOf(el, id, w);
      if (el.dataset.is === "stories")
        stories.push({ key, el, full, each: [...el.querySelectorAll<HTMLElement>("[data-story]")].map((li) => li.offsetHeight) });
      else if (isInfo(el)) infos.push({ key, el, full });
      else cache.set(key, { full, least: Math.min(full, LEAST[el.dataset.is ?? ""] ?? full) });
    }
    // Cut short, a box of team info has its All button in the heading, which can take another line.
    for (const { el } of infos) el.setAttribute("data-more", "");
    // A storyline without its support line is the least it can be.
    for (const { el } of stories) for (const li of el.querySelectorAll("[data-story]")) li.setAttribute("data-brief", "");
    for (const { key, el, full, each } of stories) {
      const brief = [...el.querySelectorAll<HTMLElement>("[data-story]")].map((li) => li.offsetHeight);
      cache.set(key, { full, least: Math.ceil(el.offsetHeight), parts: each.map((n, i) => [n, brief[i]]) });
    }
    for (const { key, el, full } of infos) {
      const { head, ends } = stops(el);
      const wanted = Number(el.dataset.least) || (LEAST[el.dataset.is ?? ""] ?? full);
      cache.set(key, { full, head, ends, tight: el.dataset.tight, least: Math.min(full, ends.find((end) => end >= wanted) ?? full) });
    }
    left = later;
  }
}

const isInfo = (el: HTMLElement) => el.dataset.is === "info" || el.dataset.is === "matchup";

/** How wide what's in a box can be: its padding isn't room. */
function roomIn(box: HTMLElement): number {
  const { paddingLeft, paddingRight } = getComputedStyle(box);
  return box.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
}

/** Whether a table goes past the side of its box, or a cell's words into the next one (Jed, Dec 30: nothing gets cut off). */
const tooWide = (box: HTMLElement) =>
  [...box.querySelectorAll<HTMLElement>("table")].some(
    (table) =>
      table.offsetWidth > roomIn(table.parentElement!) + 1 ||
      [...table.querySelectorAll<HTMLElement>("th, td")].some((cell) => cell.scrollWidth > cell.clientWidth),
  );

/** How tall a box's heading is, and every height it can stop at under it with no row, line or table heading cut (Jed, Dec 30). */
function stops(el: HTMLElement): { head: number; ends: number[] } {
  const top = el.getBoundingClientRect().top;
  // Drawn smaller, the page's rectangles are too.
  const scale = el.getBoundingClientRect().height / el.offsetHeight || 1;
  const rows = [...el.querySelectorAll<HTMLElement>("tr, dl > div, p, h4")].map((row) => {
    const { top: from, bottom } = row.getBoundingClientRect();
    return { from: (from - top) / scale, to: (bottom - top) / scale, says: !row.matches("h4, thead tr") };
  });
  const ends = rows.filter(({ to, says }) => says && !rows.some((r) => r.from < to - 1 && r.to > to + 1)).map(({ to }) => Math.ceil(to));
  return { head: Math.ceil(el.querySelector<HTMLElement>(".yb-band")?.offsetHeight ?? 22), ends: [...new Set(ends)].sort((a, b) => a - b) };
}

function write(
  stage: HTMLElement,
  items: ReadonlyMap<string, HTMLElement>,
  { boxes, modes, dropped, zoom }: Fit,
  sizes: ReadonlyMap<string, Size>,
  cache: ReadonlyMap<string, Sized>,
) {
  for (const layer of stage.querySelectorAll<HTMLElement>("[data-layer]")) {
    layer.style.zoom = zoom === 1 ? "" : String(zoom);
    layer.style.width = zoom === 1 ? "" : px(stage.clientWidth / zoom);
    layer.style.height = zoom === 1 ? "" : px(stage.clientHeight / zoom);
  }
  for (const [id, el] of items) {
    const box = boxes.get(id);
    if (!box) {
      el.style.display = "none";
      continue;
    }
    el.style.display = "";
    el.style.left = px(box.x);
    el.style.top = px(box.y);
    el.style.width = px(box.w);
    el.style.height = px(box.h);
    el.toggleAttribute("data-dropped", dropped.has(id));
    const mode = modes.get(id);
    if (mode) {
      el.dataset.mode = mode === "behind" ? "chip" : mode;
      el.toggleAttribute("data-behind", mode === "behind");
      const size = sizes.get(id);
      if (mode === "rest" && size) {
        const { room, lines, lean, sub, say } = dress(size, box.h, sayLines(size, box.w, el.dataset.says ?? ""), box.w);
        el.style.setProperty("--say", String(say));
        el.toggleAttribute("data-unsaid", say === 0);
        el.style.setProperty("--lines", String(lines));
        el.style.setProperty("--sub", String(sub));
        el.toggleAttribute("data-bare", lines === 0);
        const used = choose(el, lines, box.w * size.notes.share - size.notes.less);
        // What the notes leave blank goes to the stats that didn't fit on the first line (yours.css, `--deep`). A few px of a
        // box's own padding may go too.
        if (size.wraps) el.style.setProperty("--deep", String(size.wraps.rows + Math.max(0, Math.floor((room - used * NOTE_H + 4) / size.wraps.tall))));
        el.toggleAttribute("data-lean", lean);
      }
    }
    const known = cache.get(keyOf(el, id, box.w));
    el.removeAttribute("data-all-open");
    if (isInfo(el)) {
      const more = Boolean(known && known.full > box.h + 1);
      el.toggleAttribute("data-more", more);
      if (known?.tight) el.dataset.tight = known.tight;
      else delete el.dataset.tight;
      if (more) el.style.setProperty("--show", px((known!.ends?.findLast((end) => end <= box.h + 0.5) ?? known!.head ?? 22) - (known!.head ?? 22)));
      else el.style.removeProperty("--show");
    }
    if (el.dataset.is === "stories" && known?.parts) brief(el, known.full - box.h, known.parts);
  }
}

/**
 * Whole notes only, in their order, as many as there are lines for: one that would be cut in the middle gives its place to
 * a shorter one after it, and waits for the open player. By each note's own width, so nothing has to be measured.
 * Returns how many lines they take.
 */
function choose(el: HTMLElement, lines: number, width: number): number {
  const key = `${lines}/${Math.round(width)}`;
  if (el.dataset.chosen === key) return Number(el.dataset.noted);
  el.dataset.chosen = key;
  const notes = [...el.querySelectorAll<HTMLElement>(".yb-notes > [data-w]")];
  // A wide table keeps them on one line under the numbers, one after another.
  const flat = el.querySelector(".yb-face[data-under]") !== null;
  let left = lines;
  let room = width;
  const shown = notes.map((note) => {
    const wide = Number(note.dataset.w);
    if (flat) {
      if (wide > room) return false;
      room -= wide + 14;
      return true;
    }
    const takes = wide <= width ? 1 : Math.ceil((wide * 1.07) / Math.max(40, width));
    if (takes > left) return false;
    left -= takes;
    return true;
  });
  notes.forEach((note, i) => note.toggleAttribute("data-skip", !shown[i]));
  el.dataset.noted = String(lines - left);
  return lines - left;
}

/** The last storylines give up their support lines first, until the rest fit. Each is still on its player. */
function brief(el: HTMLElement, over: number, parts: readonly [number, number][]) {
  const list = [...el.querySelectorAll<HTMLElement>("[data-story]")];
  // Side by side, a line of them is as tall as its tallest: all of it, or none.
  const across = storyColumns(el.offsetWidth, list.length);
  let left = over;
  for (let row = Math.ceil(list.length / across) - 1; row >= 0; row--) {
    const from = row * across;
    for (let i = from; i < Math.min(list.length, from + across); i++) list[i].toggleAttribute("data-brief", left > 1);
    if (left > 1) left -= parts[from][0] - parts[from][1];
  }
}
