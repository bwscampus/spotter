import { place, type Item, type Placing, type View } from "@/lib/live/prep/place";

// =============================================================================
// Fits a team's players into their panel, whoever is open, with no scrolling
// (Jed, Dec 23). The board's writer runs it after every open and close,
// voice's included, so it's on the voice path (TECH_RULES rule 1): it reads the
// attributes React drew and, once for both teams, the heights; works out the
// grid lines (lib/live/prep/place.ts); and writes them as styles. No React
// render, nothing awaited or stored, and nothing animates.
//
// A team's newest open player is full size. The ones opened before them are a
// name and their season (data-older). When even that is too much, the newest is
// drawn tighter (data-squeeze), and in a window smaller than a laptop's the
// whole panel is drawn smaller: never scrolled, never cut.
// =============================================================================

const read = (el: HTMLElement): Item => ({
  kind: el.dataset.item as Item["kind"],
  row: Number(el.dataset.row),
  at: Number(el.dataset.at),
  span: Number(el.dataset.span),
  hidden: el.hasAttribute("data-off"),
  len: Number(el.style.getPropertyValue("--len")) || 0,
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

export function arrangePrep(root: HTMLElement) {
  const panels = [...root.querySelectorAll<HTMLElement>("[data-prep-grid]")].map((grid): Panel => {
    const children = [...grid.querySelectorAll<HTMLElement>(":scope > [data-item]")];
    // The writer numbers the open ones in the order they came.
    const open = children.filter((el) => el.hasAttribute("data-open")).sort((a, b) => Number(a.dataset.turn) - Number(b.dataset.turn));
    return { grid, children, items: children.map(read), open, width: 0, height: 0, heights: new Map() };
  });
  for (const { grid, open } of panels) {
    grid.style.zoom = "";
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
  for (const el of panel.open) panel.heights.set(el, el.offsetHeight);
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

const fit = ({ grid, children, items, width, height, heights }: Panel, zoom = 1) =>
  place(items, Number(grid.dataset.cols), (i) => children[i].hasAttribute("data-open"), {
    view: grid.dataset.view as View,
    width: width / zoom,
    height: height / zoom,
    open: (i) => heights.get(children[i]) ?? 0,
  });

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
  if (placing.row !== null) grid.toggleAttribute("data-compact", grid.dataset.view === "rows" && placing.row < ONE_LINE);
  children.forEach((el, i) => {
    const spot = placing.spots[i];
    el.style.display = spot ? "" : "none";
    el.toggleAttribute("data-small", placing.small[i]);
    if (!spot) return;
    el.style.gridRow = String(spot.row);
    el.style.gridColumn = spot.column;
  });
}
