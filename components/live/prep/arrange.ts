import { place, type Item } from "@/lib/live/prep/place";

// =============================================================================
// Makes room for open players on the prep board (Jed, Dec 22). The board's
// writer runs it after every open and close, voice's included, so it's on the
// voice path (TECH_RULES rule 1): it reads the attributes React drew, works
// out the grid lines, and writes them as styles. No React render, nothing
// awaited or stored, and nothing animates.
// =============================================================================

/** What each panel had open last time, so only a newly opened player is scrolled to. */
const before = new WeakMap<HTMLElement, Set<Element>>();

const read = (el: HTMLElement): Item => ({
  kind: el.dataset.item as Item["kind"],
  row: Number(el.dataset.row),
  at: Number(el.dataset.at),
  span: Number(el.dataset.span),
  hidden: el.hasAttribute("data-off"),
});

export function arrangePrep(root: HTMLElement) {
  for (const grid of root.querySelectorAll<HTMLElement>("[data-prep-grid]")) {
    const children = [...grid.querySelectorAll<HTMLElement>(":scope > [data-item]")];
    const { template, spots } = place(children.map(read), Number(grid.dataset.cols), (i) => children[i].hasAttribute("data-open"));
    const open = children.filter((el) => el.hasAttribute("data-open"));
    grid.style.gridTemplateRows = template;
    grid.style.setProperty("--opened", String(open.length));
    children.forEach((el, i) => {
      const spot = spots[i];
      el.style.display = spot ? "" : "none";
      if (!spot) return;
      el.style.gridRow = String(spot.row);
      el.style.gridColumn = spot.column;
    });
    const had = before.get(grid);
    before.set(grid, new Set(open));
    const fresh = open.filter((el) => !had?.has(el)).at(-1);
    if (fresh) reveal(grid.parentElement, fresh);
  }
}

/** A player called while their row is out of sight: the team's panel jumps to them (never the page). */
function reveal(panel: HTMLElement | null, tile: HTMLElement) {
  if (!panel || panel.scrollHeight <= panel.clientHeight) return;
  const top = tile.offsetTop;
  const bottom = top + tile.offsetHeight;
  if (top < panel.scrollTop) panel.scrollTop = top;
  else if (bottom > panel.scrollTop + panel.clientHeight) panel.scrollTop = Math.min(top, bottom - panel.clientHeight);
}
