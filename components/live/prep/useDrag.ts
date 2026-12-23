"use client";

import { useEffect, useEffectEvent, useRef, type RefObject } from "react";

// =============================================================================
// Dragging a player to a new spot (Jed, Dec 22): the one animation on the live
// board (TECH_RULES rule 2). The order changes under the pointer as it moves,
// so what's on screen is always what will be saved: the others slide from
// where they were to where they are (transform only, 180 ms ease-out), and the
// dropped player settles into the place already made for them, with no jump.
// Element.animate, so the board's "no transitions" CSS stays as it is.
//
// It's never on the voice path: nothing here runs until a press moves 6 px or
// Space picks a player up. A player can still be called while one is dragged.
//
// Keys: Space picks up and drops, arrows move, Esc puts everyone back.
// =============================================================================

/** TUNING: how far a press moves before it's a drag, the slide, and how near a panel's edge scrolls it. */
const START_PX = 6;
export const SLIDE_MS = 180;
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const EDGE_PX = 36;
const SCROLL_PX = 9;

export type DropTarget = { kind: "tile" | "band" | "info"; key: string };

export type DragActions = {
  /** Someone was picked up: the board starts a draft of the order. */
  start: (id: string) => void;
  /** Puts the dragged player where the target is, drawn before it returns. */
  over: (id: string, target: DropTarget) => void;
  /** One place along. */
  step: (id: string, by: 1 | -1) => void;
  /** Dropped: keep the order, or put it back. Drawn before it returns. */
  end: (id: string, keep: boolean) => void;
  /** What a screen reader hears. */
  say: (id: string, what: "up" | "moved" | "down" | "back") => void;
};

const still = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const tilesIn = (grid: HTMLElement) => [...grid.querySelectorAll<HTMLElement>(":scope > [data-tile]")];

/** Runs a change and slides every tile but the dragged one from where it was seen to where it is now. */
function slide(grid: HTMLElement, dragged: HTMLElement | null, change: () => void) {
  if (still()) return change();
  const seen = new Map(tilesIn(grid).map((tile) => [tile, tile.getBoundingClientRect()]));
  change();
  for (const tile of tilesIn(grid)) {
    if (tile === dragged) continue;
    const from = seen.get(tile);
    // A slide still under way starts again from where it had got to.
    for (const animation of tile.getAnimations()) animation.cancel();
    const to = tile.getBoundingClientRect();
    if (!from || !from.width || !to.width) continue;
    const [x, y] = [from.left - to.left, from.top - to.top];
    if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5) continue;
    tile.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: "none" }], { duration: SLIDE_MS, easing: EASE });
  }
}

type Held = { id: string; tile: HTMLElement; grab: { x: number; y: number }; at: { x: number; y: number }; over: string | null; frame: number };

export function useDrag(ref: RefObject<HTMLElement | null>, enabled: boolean, actions: DragActions) {
  const act = useEffectEvent((name: keyof DragActions, ...args: unknown[]) => (actions[name] as (...a: unknown[]) => void)(...args));
  const keys = useRef<{ id: string; tile: HTMLElement } | null>(null);

  useEffect(() => {
    const grid = ref.current;
    if (!grid || !enabled) return;
    let press: { x: number; y: number; tile: HTMLElement; pointer: number } | null = null;
    let held: Held | null = null;

    const tileOf = (target: EventTarget | null) => {
      const tile = (target as Element | null)?.closest?.<HTMLElement>("[data-tile]");
      return tile && tile.parentElement === grid && !tile.hasAttribute("data-off") ? tile : null;
    };

    /** The dragged tile stays under the pointer, wherever its place in the grid now is. */
    const follow = () => {
      if (!held) return;
      const box = grid.getBoundingClientRect();
      const { tile, grab, at } = held;
      const x = at.x - box.left - tile.offsetLeft - grab.x * tile.offsetWidth;
      const y = at.y - box.top - tile.offsetTop - grab.y * Math.min(tile.offsetHeight, tile.dataset.open === undefined ? Infinity : 80);
      tile.style.transform = `translate(${x}px, ${y}px)`;
    };

    /** What's under the pointer, by where things rest (a tile mid-slide counts where it's going). */
    const under = (): HTMLElement | null => {
      if (!held) return null;
      const box = grid.getBoundingClientRect();
      const [x, y] = [held.at.x - box.left, held.at.y - box.top];
      for (const el of grid.querySelectorAll<HTMLElement>(":scope > [data-item]:not([data-off])")) {
        if (el === held.tile || el.style.display === "none") continue;
        if (x >= el.offsetLeft && x < el.offsetLeft + el.offsetWidth && y >= el.offsetTop && y < el.offsetTop + el.offsetHeight) return el;
      }
      return null;
    };
    const keyOf = (el: HTMLElement | null) => (el ? `${el.dataset.item}:${el.dataset.key}` : null);

    const consider = () => {
      if (!held) return;
      const el = under();
      const key = keyOf(el);
      // Only a new target moves anyone: a tile that slid under a still pointer isn't one, so nothing flickers back and forth.
      if (key === held.over) return;
      held.over = key;
      if (!el) return;
      const { id, tile } = held;
      slide(grid, tile, () => act("over", id, { kind: el.dataset.item, key: el.dataset.key }));
      held.over = keyOf(under());
      follow();
    };

    /** Near the panel's top or bottom edge it scrolls, for a roster longer than the screen. */
    const edge = () => {
      if (!held) return;
      const panel = grid.parentElement;
      if (panel) {
        const box = panel.getBoundingClientRect();
        const by = held.at.y < box.top + EDGE_PX ? -SCROLL_PX : held.at.y > box.bottom - EDGE_PX ? SCROLL_PX : 0;
        const was = panel.scrollTop;
        if (by) panel.scrollTop += by;
        if (panel.scrollTop !== was) {
          follow();
          consider();
        }
      }
      held.frame = requestAnimationFrame(edge);
    };

    const lift = (event: PointerEvent) => {
      const { tile, x, y } = press!;
      const box = tile.getBoundingClientRect();
      const open = tile.hasAttribute("data-open");
      held = {
        id: tile.dataset.key!,
        tile,
        grab: { x: (x - box.left) / box.width, y: Math.min(1, (y - box.top) / (open ? Math.min(box.height, 80) : box.height)) },
        at: { x: event.clientX, y: event.clientY },
        over: null,
        frame: 0,
      };
      act("start", held.id);
      tile.setAttribute("data-lifted", "");
      grid.setAttribute("data-dragging", "");
      act("say", held.id, "up");
      follow();
      held.over = keyOf(under());
      held.frame = requestAnimationFrame(edge);
    };

    const drop = (keep: boolean) => {
      const done = held;
      held = null;
      press = null;
      if (!done) return;
      cancelAnimationFrame(done.frame);
      const { tile, id } = done;
      const from = tile.getBoundingClientRect();
      grid.removeAttribute("data-dragging");
      slide(grid, tile, () => act("end", id, keep));
      tile.style.transform = "";
      const to = tile.getBoundingClientRect();
      const settled = () => tile.removeAttribute("data-lifted");
      if (still()) settled();
      else {
        const settle = tile.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)` }, { transform: "none" }], {
          duration: SLIDE_MS,
          easing: EASE,
        });
        settle.onfinish = settled;
        settle.oncancel = settled;
      }
      act("say", id, keep ? "down" : "back");
    };

    const onDown = (event: PointerEvent) => {
      // A finger scrolls a long roster; a mouse or trackpad drags.
      if (event.button !== 0 || event.pointerType === "touch" || held) return;
      if ((event.target as Element).closest("[data-close]")) return;
      const tile = tileOf(event.target);
      if (tile) press = { x: event.clientX, y: event.clientY, tile, pointer: event.pointerId };
    };
    const onMove = (event: PointerEvent) => {
      if (!press || event.pointerId !== press.pointer) return;
      if (!held) {
        if (Math.hypot(event.clientX - press.x, event.clientY - press.y) < START_PX) return;
        if (keys.current) putDown(true);
        lift(event);
      }
      held!.at = { x: event.clientX, y: event.clientY };
      follow();
      consider();
    };
    const onUp = (event: PointerEvent) => {
      if (!press || event.pointerId !== press.pointer) return;
      if (!held) {
        press = null;
        return;
      }
      drop(true);
      // The click that ends a drag opens nobody and checks nothing off.
      const swallow = (click: MouseEvent) => {
        click.stopPropagation();
        click.preventDefault();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener("click", swallow, true), 0);
    };
    const onCancel = () => (held ? drop(false) : (press = null));

    const putDown = (keep: boolean) => {
      const up = keys.current;
      if (!up) return;
      keys.current = null;
      up.tile.removeAttribute("data-lifted");
      slide(grid, null, () => act("end", up.id, keep));
      act("say", up.id, keep ? "down" : "back");
      refocus(up.tile);
    };
    // Moving a focused element in the document drops its focus.
    const refocus = (tile: HTMLElement) =>
      tile.querySelector<HTMLElement>(tile.hasAttribute("data-open") ? "[data-close]" : "[data-face='rest']")?.focus({ preventScroll: true });

    const onKey = (event: KeyboardEvent) => {
      if (held && event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        drop(false);
        return;
      }
      const up = keys.current;
      const tile = tileOf(event.target);
      if (!up) {
        if (event.key !== " " || event.repeat || !tile || !(event.target as Element).closest("[data-face='rest']")) return;
        event.preventDefault();
        keys.current = { id: tile.dataset.key!, tile };
        act("start", tile.dataset.key!);
        tile.setAttribute("data-lifted", "");
        act("say", tile.dataset.key!, "up");
        return;
      }
      const by = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
      if (by) {
        // Up and down go a whole row in Boxes: as many places as it is across.
        const places = event.key === "ArrowDown" || event.key === "ArrowUp" ? Number(grid.dataset.cols) : 1;
        slide(grid, null, () => {
          for (let i = 0; i < places; i++) act("step", up.id, by);
        });
        refocus(up.tile);
        up.tile.scrollIntoView({ block: "nearest" });
        act("say", up.id, "moved");
      } else if (event.key === " " || event.key === "Enter") putDown(true);
      else if (event.key === "Escape") putDown(false);
      else return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    // A button's Space presses on the way up: not when it picked someone up.
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === " " && tileOf(event.target) && (event.target as Element).closest("[data-face='rest']")) event.preventDefault();
    };
    const onBlur = () => {
      // Focus leaves for a moment while React moves the element; gone for good means put down where they are.
      window.setTimeout(() => {
        if (keys.current && !keys.current.tile.contains(document.activeElement)) putDown(true);
      }, 0);
    };

    grid.addEventListener("pointerdown", onDown);
    grid.addEventListener("focusout", onBlur);
    grid.addEventListener("keyup", onKeyUp);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("blur", onCancel);
    window.addEventListener("keydown", onKey, true);
    return () => {
      if (held) cancelAnimationFrame(held.frame);
      held = null;
      keys.current = null;
      grid.removeEventListener("pointerdown", onDown);
      grid.removeEventListener("focusout", onBlur);
      grid.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("blur", onCancel);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [ref, enabled]);
}
