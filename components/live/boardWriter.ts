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
// - Up to MAX_OPEN tiles stay open on the whole board, from either team (Jed,
//   Dec 3, voice); a fourth closes the oldest. Opening a tile that's already
//   open changes nothing: it doesn't become the newest again.
// - The newest open tile carries data-newest (the accent outline); Esc closes it.
// - An open tile may carry data-scoring: its scoring stats go first (CSS order).
// - A layout that makes room by more than CSS (a formation spot spreading into
//   its empty neighbours) passes `arrange`, run after every change. It writes
//   styles straight to the DOM too.
// - A tile a booth partner opened (Jed, Dec 6) carries data-from="partner"
//   and the partner's name in its [data-partner-tag]: a still mark.
// - A button with data-opens="<a tile's key>" opens that tile (a roster list).
// - Tiles may move or resize, instantly (rule 2): nothing here animates.
// =============================================================================

import { coachUp, quietCoach, sayCoach } from "./coach";
import { closeSchedules } from "./schedule";

/** How many tiles stay open at once (Jed, Dec 3). */
export const MAX_OPEN = 3;

/** How a tile was closed: its ×, a key (Esc, X, 2, 3), the board (a fourth opening, voice taking it down, Tab) or a tap. */
export type CloseHow = "x" | "key" | "board";

/** How a tile was opened: a tap or click on it, a call from the screen (the voice step), or a booth partner's laptop. */
export type OpenHow = "tap" | "call" | "partner";

/** `from`: the booth partner whose laptop opened it, as the mark names them ("Sam"). `byHand`: picked in the … menu, so counted as a tap. */
export type OpenOptions = { scoring?: boolean; from?: string; byHand?: boolean };

export interface BoardWriter {
  /** Opens one tile by its data-tile key. */
  open(tileKey: string, options?: OpenOptions): void;
  /** Opens a player by id, wherever the board draws them (the voice step). False when they're not on this board. */
  openPlayer(playerId: string, options?: OpenOptions): boolean;
  /** Closes a player's open tile, wherever it is. False when none is open. */
  closePlayer(playerId: string, how?: CloseHow): boolean;
  /** Puts back a player the board closed to make room for one who was then taken off, as the oldest: not a new open, so nobody is told. */
  reopen(playerId: string): void;
  close(tileKey: string, how?: CloseHow): void;
  /** Moves an open player to another of their places, as open as they were: not a new open, so nobody is told and the order holds. */
  moveTo(tileKey: string, otherKey: string): void;
  /** Esc: closes the newest open tile; the one before it becomes the newest. */
  closeNewest(how?: CloseHow): void;
  /** Closes the open tile `slot` places back from the newest (0 is the newest), and says whose it was. Null when there's none. */
  closeAt(slot: number, how?: CloseHow): string | null;
  /** The open tiles' players, newest first. */
  openPlayers(): string[];
  /** A coach's name was said: their line opens into its card, or gets its edge. It isn't one of the three tiles. */
  sayCoach(side: "home" | "away"): void;
  /** Whose coach is up. */
  coachUp(): "home" | "away" | null;
  /** Puts the coach's line back: another name, a click or Esc. False when none was up. */
  closeCoach(): boolean;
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
    tile.removeAttribute("data-scoring");
    tile.removeAttribute("data-from");
  }
  if (rest) rest.hidden = open;
  if (face) face.hidden = !open;
  if (hadFocus) (open ? face?.querySelector<HTMLElement>("[data-close]") : rest)?.focus();
}

export function createBoardWriter(
  root: HTMLElement,
  options: {
    arrange?: (root: HTMLElement) => void;
    /** Told after a tile closes, with its player and how, so the screen can count × presses. */
    onClose?: (playerId: string, how: CloseHow) => void;
    /**
     * Told when a closed tile opens, with its player and how: the game's count of tiles shown (lib/recap/tally.ts).
     * Never for a tile that was already open. Called synchronously on the voice path, so it must only count.
     */
    onOpen?: (playerId: string, how: OpenHow) => void;
    /**
     * Told after onOpen, the same way: the booth (Jed, Dec 6) queues this
     * laptop's own opens here for its partners. Called synchronously on the
     * voice path, so it must only queue; the sending waits for paint.
     */
    onShare?: (playerId: string, how: OpenHow) => void;
    /**
     * Told after any open or close, however it came (voice, a tap, a key, ×),
     * with the open tiles' players, newest first: the left column lights their
     * storylines (Phase 5). Called synchronously, so it must only flip attributes.
     */
    onOpenChange?: (players: string[]) => void;
  } = {},
): BoardWriter {
  // Oldest first; the last is the newest.
  let order: HTMLElement[] = [];

  const settle = () => {
    order = order.filter((tile) => tile.isConnected && tile.hasAttribute("data-open"));
    order.forEach((tile, i) => {
      tile.toggleAttribute("data-newest", i === order.length - 1);
      // Which came first, for a board that gives a team's newest the most room.
      tile.dataset.turn = String(i);
    });
    options.arrange?.(root);
    options.onOpenChange?.(order.map((tile) => tile.dataset.player ?? "").reverse());
  };

  const closeCoach = () => {
    const up = quietCoach(root);
    if (up) options.arrange?.(root);
    return up;
  };

  const closed = (tile: HTMLElement, how: CloseHow) => {
    if (tile.dataset.player) options.onClose?.(tile.dataset.player, how);
  };

  const openTile = (tile: HTMLElement, opts: OpenOptions = {}, how: OpenHow = "call") => {
    order = order.filter((t) => t.isConnected && t.hasAttribute("data-open"));
    // A player drawn in two places opens in one. Already open: nothing changes but what was over them (a schedule).
    if (order.some((t) => t === tile || t.dataset.player === tile.dataset.player)) {
      closeSchedules(root.closest("[data-live-board]"));
      closeCoach();
      return;
    }
    while (order.length >= MAX_OPEN) {
      const oldest = order.shift()!;
      show(oldest, false);
      closed(oldest, "board");
    }
    // Settling arranges the board, so the coach's room is given back in the same go.
    quietCoach(root);
    order.push(tile);
    tile.toggleAttribute("data-scoring", Boolean(opts.scoring));
    if (opts.from) {
      tile.setAttribute("data-from", "partner");
      for (const tag of tile.querySelectorAll<HTMLElement>("[data-partner-tag]")) tag.textContent = `Opened by ${opts.from}`;
    }
    show(tile, true);
    settle();
    if (tile.dataset.player) {
      options.onOpen?.(tile.dataset.player, how);
      options.onShare?.(tile.dataset.player, how);
    }
  };

  const closeTile = (tile: HTMLElement, how: CloseHow) => {
    if (!tile.hasAttribute("data-open")) return;
    show(tile, false);
    order = order.filter((t) => t !== tile);
    settle();
    closed(tile, how);
  };

  const closeAllTiles = () => {
    const open = [...root.querySelectorAll<HTMLElement>("[data-tile][data-open]")];
    for (const tile of open) show(tile, false);
    quietCoach(root);
    order = [];
    settle();
    // Told like any other close, so the screen forgets what it knew about them (who opened with a namesake).
    for (const tile of open) closed(tile, "board");
  };

  const tileOf = (id: string): HTMLElement | undefined => {
    // Never inside an arrangement the board has hidden (football's other possession).
    const tiles = [...root.querySelectorAll<HTMLElement>(`[data-player="${esc(id)}"]`)].filter((t) => !t.parentElement?.closest("[hidden]"));
    // The first place the board actually shows them, else a chip drawn hidden past its box's room (it shows when open).
    return tiles.find((t) => (typeof t.checkVisibility === "function" ? t.checkVisibility() : true)) ?? tiles[0];
  };

  const onClick = (event: MouseEvent) => {
    const target = event.target as Element | null;
    closeCoach();
    // A name somewhere else on the board (a roster list by number, the field) opens that player's own tile.
    const spot = target?.closest<HTMLElement>("[data-opens]");
    if (spot && root.contains(spot)) {
      const its = root.querySelector<HTMLElement>(tileSelector(spot.dataset.opens!));
      if (its) openTile(its, {}, "tap");
      return;
    }
    const tile = target?.closest<HTMLElement>("[data-tile]");
    if (!tile || !root.contains(tile)) return;
    if (target?.closest("[data-close]")) closeTile(tile, "x");
    else if (target?.closest("[data-face='rest']")) openTile(tile, {}, "tap");
  };
  root.addEventListener("click", onClick);
  // A board that swaps what it shows by itself (the formation's Tab) asks for every tile to close first.
  const onCloseAll = () => closeAllTiles();
  root.addEventListener(CLOSE_ALL_EVENT, onCloseAll);

  return {
    open(key, opts) {
      const tile = root.querySelector<HTMLElement>(tileSelector(key));
      if (tile) openTile(tile, opts, opts?.from ? "partner" : "call");
    },
    openPlayer(id, opts) {
      const tile = tileOf(id);
      if (!tile) return false;
      openTile(tile, opts, opts?.from ? "partner" : opts?.byHand ? "tap" : "call");
      return true;
    },
    closePlayer(id, how = "board") {
      const tile = order.find((t) => t.dataset.player === id && t.hasAttribute("data-open"));
      if (!tile) return false;
      closeTile(tile, how);
      return true;
    },
    reopen(id) {
      order = order.filter((t) => t.isConnected && t.hasAttribute("data-open"));
      if (order.length >= MAX_OPEN || order.some((t) => t.dataset.player === id)) return;
      const tile = tileOf(id);
      if (!tile) return;
      order.unshift(tile);
      show(tile, true);
      settle();
    },
    close(key, how = "board") {
      const tile = root.querySelector<HTMLElement>(tileSelector(key));
      if (tile) closeTile(tile, how);
    },
    moveTo(key, otherKey) {
      const [tile, other] = [key, otherKey].map((k) => root.querySelector<HTMLElement>(tileSelector(k)));
      const at = tile ? order.indexOf(tile) : -1;
      if (!tile || !other || at < 0 || order.includes(other)) return;
      for (const mark of ["data-scoring", "data-from"]) {
        const value = tile.getAttribute(mark);
        if (value !== null) other.setAttribute(mark, value);
      }
      const said = tile.querySelector("[data-partner-tag]")?.textContent ?? "";
      for (const tag of other.querySelectorAll("[data-partner-tag]")) tag.textContent = said;
      show(tile, false);
      show(other, true);
      order[at] = other;
      settle();
    },
    closeNewest(how = "key") {
      const newest = order[order.length - 1];
      if (newest) closeTile(newest, how);
    },
    closeAt(slot, how = "key") {
      const open = order.filter((t) => t.isConnected && t.hasAttribute("data-open"));
      const tile = open[open.length - 1 - slot];
      if (!tile) return null;
      closeTile(tile, how);
      return tile.dataset.player ?? null;
    },
    openPlayers() {
      return order
        .filter((t) => t.isConnected && t.hasAttribute("data-open"))
        .map((t) => t.dataset.player ?? "")
        .reverse();
    },
    sayCoach(side) {
      // Like a player called: never under a schedule.
      closeSchedules(root.closest("[data-live-board]"));
      if (sayCoach(root, side)) options.arrange?.(root);
    },
    coachUp: () => coachUp(root),
    closeCoach,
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
