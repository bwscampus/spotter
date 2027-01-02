import { place, resize, type Item, type Placing, type Room, type View } from "@/lib/live/prep/place";
import { zoomOf } from "../zoom";

// =============================================================================
// Fits a team's players into their panel, whoever is open, with no scrolling
// (Jed, Dec 23). The board's writer runs it after every open and close,
// voice's included, so it's on the voice path (TECH_RULES rule 1): it reads the
// attributes React drew and, once for both teams, the heights; works out the
// grid lines (lib/live/prep/place.ts); and writes them as styles. No React
// render, nothing awaited or stored, and nothing animates.
//
// A team's newest open player is full size. The ones opened before them are a
// name and their season (data-older). While someone is open, the coach's line steps
// aside if that keeps teammates' numbers on the board (data-fold). When even that is too much, the newest is drawn
// tighter (data-squeeze), and in a window smaller than a laptop's the
// whole panel is drawn smaller: never scrolled, never cut.
// =============================================================================

const read = (el: HTMLElement): Item => ({
  kind: el.dataset.item as Item["kind"],
  row: Number(el.dataset.row),
  at: Number(el.dataset.at),
  span: Number(el.dataset.span),
  hidden: el.hasAttribute("data-off"),
  len: Number(el.style.getPropertyValue("--len")) || 0,
  weight: el.dataset.weight === undefined ? 1 : Number(el.dataset.weight),
});

type Panel = {
  grid: HTMLElement;
  children: HTMLElement[];
  items: Item[];
  open: HTMLElement[];
  width: number;
  height: number;
  heights: Map<HTMLElement, number>;
};

/** TUNING: how much tighter the newest open player goes, and the row height under which Rows are one line. */
const SQUEEZES = ["1", "2"];
const ONE_LINE = 38;

function panelOf(grid: HTMLElement): Panel {
  const children = [...grid.querySelectorAll<HTMLElement>(":scope > [data-item]")];
  // The writer numbers the open ones in the order they came.
  const open = children.filter((el) => el.hasAttribute("data-open")).sort((a, b) => Number(a.dataset.turn) - Number(b.dataset.turn));
  return { grid, children, items: children.map(read), open, width: 0, height: 0, heights: new Map() };
}

/** The sizes the section at `band` and the one above it get when the line between them is dragged `by` px, by their bands. */
export function resized(grid: HTMLElement, band: HTMLElement, by: number): Map<HTMLElement, number> | null {
  const panel = panelOf(grid);
  measure(panel);
  const zoom = parseFloat(grid.style.zoom) || 1;
  const { children, items } = panel;
  const made = resize(
    items,
    Number(grid.dataset.cols),
    (i) => children[i].hasAttribute("data-open"),
    roomIn(panel, zoom),
    children.indexOf(band),
    by / zoomOf(grid),
  );
  return made && new Map([...made].map(([i, weight]) => [children[i], weight]));
}

export function arrangePrep(root: HTMLElement) {
  const panels = [...root.querySelectorAll<HTMLElement>("[data-prep-grid]")].map(panelOf);
  for (const { grid, open } of panels) {
    grid.style.zoom = "";
    grid.closest(".pb-team")?.removeAttribute("data-fold");
    open.forEach((el, i) => {
      el.toggleAttribute("data-older", i < open.length - 1);
      el.removeAttribute("data-squeeze");
      el.removeAttribute("data-stack");
      // A shrunk teammate just called: its small type isn't what's measured.
      el.removeAttribute("data-small");
      // At their full width before they're measured.
      el.style.display = "";
      el.style.gridColumn = "1 / -1";
    });
  }
  // Every read together, after every write: one layout.
  for (const panel of panels) measure(panel);
  stackNotes(panels);
  for (const panel of panels) {
    let placing = fit(panel);
    const team = panel.grid.closest(".pb-team");
    const shrunk = ({ small }: Placing) => small.filter(Boolean).length;
    if (panel.open.length && team?.querySelector(".pb-coach:not([data-said])") && (placing.over || shrunk(placing))) {
      team.setAttribute("data-fold", "");
      measure(panel);
      const folded = fit(panel);
      if (placing.over || shrunk(folded) < shrunk(placing)) placing = folded;
      else {
        team.removeAttribute("data-fold");
        measure(panel);
      }
    }
    for (const squeeze of SQUEEZES) {
      if (!placing.over || !panel.open.length) break;
      panel.open.at(-1)!.setAttribute("data-squeeze", squeeze);
      measure(panel);
      placing = fit(panel);
    }
    write(panel, placing);
  }
}

function measure(panel: Panel) {
  panel.width = panel.grid.parentElement?.clientWidth ?? 0;
  panel.height = panel.grid.parentElement?.clientHeight ?? 0;
  // Rounded up: three open ones a third of a pixel taller each would push the last row past the edge.
  // Its style's height, in the panel's own px: getBoundingClientRect's is whatever it's drawn at, by a zoom or the landing page's scale.
  for (const el of panel.open) panel.heights.set(el, Math.ceil(parseFloat(getComputedStyle(el).height) - 0.01));
}

/** The newest open player's notes go above their numbers, not beside them, where that's shorter or the numbers don't fit beside them. */
function stackNotes(panels: Panel[]) {
  const tall = panels.flatMap((panel) => {
    const el = panel.open.at(-1);
    const [notes, tables] = [el?.querySelector<HTMLElement>(".pb-notes"), el?.querySelector<HTMLElement>(".pb-tables")];
    if (!el || !notes || !tables) return [];
    const body = tables.parentElement!;
    const over = body.scrollWidth > body.clientWidth;
    return over || notes.offsetHeight > tables.offsetHeight + 8 ? [{ panel, el, over }] : [];
  });
  for (const { el } of tall) el.setAttribute("data-stack", "");
  for (const { panel, el, over } of tall) {
    const height = el.offsetHeight;
    if (over || height < panel.heights.get(el)!) panel.heights.set(el, height);
    else el.removeAttribute("data-stack");
  }
}

const roomIn = ({ grid, children, width, height, heights }: Panel, zoom = 1): Room => ({
  view: grid.dataset.view as View,
  width: width / zoom,
  height: height / zoom,
  open: (i) => heights.get(children[i]) ?? 0,
});
const fit = (panel: Panel, zoom = 1) => {
  const { grid, children, items } = panel;
  return place(items, Number(grid.dataset.cols), (i) => children[i].hasAttribute("data-open"), roomIn(panel, zoom));
};

function write(panel: Panel, placing: Placing) {
  const { grid, children, height } = panel;
  if (placing.over) {
    const zoom = height / (height + placing.over);
    grid.style.zoom = String(zoom);
    placing = fit(panel, zoom);
  }
  grid.style.gridTemplateRows = placing.template;
  grid.style.setProperty("--band", `${placing.band}px`);
  grid.style.setProperty("--gap", `${placing.gap}px`);
  const rows = grid.dataset.view === "rows";
  children.forEach((el, i) => {
    const spot = placing.spots[i];
    // By section: a tall one beside a short one keeps its two lines.
    el.toggleAttribute("data-compact", rows && (placing.tall[i] ?? 0) < ONE_LINE);
    el.style.display = spot ? "" : "none";
    el.toggleAttribute("data-small", placing.small[i]);
    if (!spot) return;
    el.style.gridRow = String(spot.row);
    el.style.gridColumn = spot.column;
  });
}
