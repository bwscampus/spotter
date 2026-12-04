// =============================================================================
// Opening and closing tiles on the live board (TECH_RULES rule 1): a DOM flip,
// never a React render. Every tile is drawn once with both its faces, the
// resting one shown and the open one hidden; opening writes a few attributes
// and nothing else, so it costs the same with 10 players or 100.
//
//   <div data-tile="<unique key>" data-player="<player id>" data-team="home">
//     <… data-face="rest">   the resting chip or row (a button)
//     <… data-face="open" hidden>   the open tile (with a [data-close] button)
//   </div>
//
// - One open tile per team: a second from the same team replaces the first.
// - The newest open tile carries data-newest; Esc closes it (closeNewest).
// - A layout that makes room by more than CSS (a formation spot spreading into
//   its empty neighbours) passes `arrange`, run after every change. It writes
//   styles straight to the DOM too.
// - Tiles may move or resize, instantly (rule 2): nothing here animates.
// =============================================================================

export interface BoardWriter {
  /** Opens one tile by its data-tile key (a click). */
  open(tileKey: string): void;
  /** Opens a player by id, wherever the board draws them (the voice step). False when they're not on this board. */
  openPlayer(playerId: string): boolean;
  close(tileKey: string): void;
  /** Esc: closes the newest open tile; the one before it becomes the newest. */
  closeNewest(): void;
  closeAll(): void;
  /** The open tiles' keys, oldest first. */
  openKeys(): string[];
  /** Stops listening to the board's clicks. */
  destroy(): void;
}

/** Dispatched (bubbling) from inside the board to close every open tile. */
export const CLOSE_ALL_EVENT = "board:closeall";

const esc = (value: string) => (typeof CSS !== "undefined" && CSS.escape ? CSS.escape(value) : value.replace(/["\\]/g, "\\$&"));
const tileSelector = (key: string) => `[data-tile="${esc(key)}"]`;

function faces(tile: Element) {
  return {
    rest: tile.querySelector<HTMLElement>(":scope [data-face='rest']"),
    open: tile.querySelector<HTMLElement>(":scope [data-face='open']"),
  };
}

function show(tile: HTMLElement, open: boolean) {
  const { rest, open: face } = faces(tile);
  // Focus that was on the face being hidden (a keyboard Enter or ×) moves to the other face, not to the page.
  const hadFocus = (open ? rest : face)?.contains(document.activeElement) ?? false;
  if (open) tile.setAttribute("data-open", "");
  else {
    tile.removeAttribute("data-open");
    tile.removeAttribute("data-newest");
  }
  if (rest) rest.hidden = open;
  if (face) face.hidden = !open;
  if (hadFocus) (open ? face?.querySelector<HTMLElement>("[data-close]") : rest)?.focus();
}

export function createBoardWriter(root: HTMLElement, options: { arrange?: (root: HTMLElement) => void } = {}): BoardWriter {
  // Oldest first; the last is the newest.
  let order: HTMLElement[] = [];

  const settle = () => {
    order = order.filter((tile) => tile.isConnected && tile.hasAttribute("data-open"));
    order.forEach((tile, i) => tile.toggleAttribute("data-newest", i === order.length - 1));
    options.arrange?.(root);
  };

  const openTile = (tile: HTMLElement) => {
    const team = tile.dataset.team;
    for (const other of order) if (other !== tile && other.dataset.team === team) show(other, false);
    order = order.filter((t) => t !== tile);
    order.push(tile);
    show(tile, true);
    settle();
  };

  const closeTile = (tile: HTMLElement) => {
    show(tile, false);
    order = order.filter((t) => t !== tile);
    settle();
  };

  const closeAllTiles = () => {
    for (const tile of root.querySelectorAll<HTMLElement>("[data-tile][data-open]")) show(tile, false);
    order = [];
    settle();
  };

  const onClick = (event: MouseEvent) => {
    const target = event.target as Element | null;
    const tile = target?.closest<HTMLElement>("[data-tile]");
    if (!tile || !root.contains(tile)) return;
    if (target?.closest("[data-close]")) closeTile(tile);
    else if (target?.closest("[data-face='rest']")) openTile(tile);
  };
  root.addEventListener("click", onClick);
  // A board that swaps what it shows by itself (the formation's Tab) asks for every tile to close first.
  const onCloseAll = () => closeAllTiles();
  root.addEventListener(CLOSE_ALL_EVENT, onCloseAll);

  return {
    open(key) {
      const tile = root.querySelector<HTMLElement>(tileSelector(key));
      if (tile) openTile(tile);
    },
    openPlayer(id) {
      const tiles = [...root.querySelectorAll<HTMLElement>(`[data-player="${esc(id)}"]`)];
      // The first place the board actually shows them.
      const tile = tiles.find((t) => (typeof t.checkVisibility === "function" ? t.checkVisibility() : true)) ?? tiles[0];
      if (!tile) return false;
      openTile(tile);
      return true;
    },
    close(key) {
      const tile = root.querySelector<HTMLElement>(tileSelector(key));
      if (tile) closeTile(tile);
    },
    closeNewest() {
      const newest = order[order.length - 1];
      if (newest) closeTile(newest);
    },
    closeAll: closeAllTiles,
    openKeys() {
      return order.filter((tile) => tile.isConnected && tile.hasAttribute("data-open")).map((tile) => tile.dataset.tile ?? "");
    },
    destroy() {
      root.removeEventListener("click", onClick);
      root.removeEventListener(CLOSE_ALL_EVENT, onCloseAll);
    },
  };
}
