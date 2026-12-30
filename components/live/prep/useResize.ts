"use client";

import { useEffect, useEffectEvent, type RefObject } from "react";
import { arrangePrep, resized } from "./arrange";

// =============================================================================
// Dragging the line between two sections, like a window's edge (Jed, Dec 30):
// starters get taller, the bench gets shorter, and nobody else moves. The
// heights are worked out and written the way an open player's are (./arrange.ts),
// straight to the DOM as the pointer moves, so nothing here animates
// (TECH_RULES rule 2) and React hears about it once, when it's let go.
//
// Keys, on the line: up and down move it, Enter puts it back. A double click
// puts it back too. Esc while dragging leaves it where it was.
// =============================================================================

/** TUNING: how far an arrow key moves the line, in px. */
const STEP = 16;

/** `made`: each changed section's height beside an even share (lib/live/prep/order.ts, sizesOf). */
export type ResizeActions = { commit: (made: Record<string, number>) => void };

type Held = { band: HTMLElement; from: number; pointer: number; was: Map<HTMLElement, string>; made: Map<HTMLElement, number> };

export function useResize(panel: RefObject<HTMLElement | null>, ref: RefObject<HTMLElement | null>, enabled: boolean, actions: ResizeActions) {
  const commit = useEffectEvent((made: Map<HTMLElement, number>) => {
    const sizes = Object.fromEntries([...made].flatMap(([band, weight]) => (band.dataset.size ? [[band.dataset.size, weight]] : [])));
    if (Object.keys(sizes).length) actions.commit(sizes);
  });

  useEffect(() => {
    const grid = ref.current;
    if (!grid || !enabled) return;
    let held: Held | null = null;

    const bandOf = (target: EventTarget | null) =>
      (target as Element | null)?.closest<HTMLElement>("[data-grip]")?.closest<HTMLElement>("[data-item='band']") ?? null;
    const draw = () => {
      if (panel.current) arrangePrep(panel.current);
    };
    const put = (weights: Map<HTMLElement, number | string>) => {
      for (const [band, weight] of weights) band.dataset.weight = String(weight);
    };
    const weightsNow = () => new Map([...grid.querySelectorAll<HTMLElement>(":scope > [data-item='band']")].map((band) => [band, band.dataset.weight ?? "1"]));

    /** The line `by` px from where it was picked up, always worked out from there, so it never drifts. */
    const move = (by: number) => {
      if (!held) return;
      put(held.was);
      held.made = resized(grid, held.band, by) ?? new Map();
      put(held.made);
      draw();
    };
    const done = (keep: boolean) => {
      if (!held) return;
      const { made, was } = held;
      held = null;
      grid.removeAttribute("data-resizing");
      if (keep) return commit(made);
      put(was);
      draw();
    };

    const onDown = (event: PointerEvent) => {
      const band = bandOf(event.target);
      if (!band || event.button !== 0 || held) return;
      event.preventDefault();
      band.querySelector<HTMLElement>("[data-grip]")?.focus({ preventScroll: true });
      held = { band, from: event.clientY, pointer: event.pointerId, was: weightsNow(), made: new Map() };
      grid.setAttribute("data-resizing", "");
    };
    const onMove = (event: PointerEvent) => {
      if (held && event.pointerId === held.pointer) move(event.clientY - held.from);
    };
    const onUp = (event: PointerEvent) => {
      if (held && event.pointerId === held.pointer) done(true);
    };
    const onCancel = () => done(false);

    /** The first step of a key that changes anything: crowded sections, and one down to names, need a longer one. */
    const stepped = (band: HTMLElement, step: number) => {
      const said = (made: Map<HTMLElement, number> | null) => [...(made ?? [])].map(([el, weight]) => `${el.dataset.size}:${weight}`).join();
      const still = said(resized(grid, band, 0));
      for (let by = step; Math.abs(by) <= grid.clientHeight; by += step) {
        const made = resized(grid, band, by);
        if (said(made) !== still) return made;
      }
      return null;
    };

    /** Back to even, on both sides of the line. */
    const reset = (band: HTMLElement) => {
      const row = (el: HTMLElement) => Number(el.dataset.row);
      const bands = [...grid.querySelectorAll<HTMLElement>(":scope > [data-item='band']:not([data-off])")];
      const above = bands.filter((el) => row(el) < row(band)).at(-1);
      const made = new Map(bands.filter((el) => row(el) === row(band) || (above && row(el) === row(above))).map((el) => [el, 1]));
      put(made);
      draw();
      commit(made);
    };
    const onDouble = (event: MouseEvent) => {
      const band = bandOf(event.target);
      if (band) reset(band);
    };
    const onKey = (event: KeyboardEvent) => {
      if (held && event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        return done(false);
      }
      const band = bandOf(event.target);
      if (!band || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "Enter") reset(band);
      else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        const made = stepped(band, event.key === "ArrowUp" ? -STEP : STEP);
        if (made?.size) {
          put(made);
          draw();
          commit(made);
        }
      } else return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };

    grid.addEventListener("pointerdown", onDown);
    grid.addEventListener("dblclick", onDouble);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("blur", onCancel);
    window.addEventListener("keydown", onKey, true);
    return () => {
      held = null;
      grid.removeEventListener("pointerdown", onDown);
      grid.removeEventListener("dblclick", onDouble);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("blur", onCancel);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [panel, ref, enabled]);
}
