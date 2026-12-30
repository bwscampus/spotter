// =============================================================================
// A team's full schedule, over the players on its own side of the board (Jed,
// Dec 30): a click on its next two games opens it. Both teams' are drawn with
// the board and hidden, so opening one is an attribute flip, like a tile
// (TECH_RULES rules 1 and 2): no React render, no animation, nothing awaited or
// stored. A name being called closes it, so it's never over the player who
// just came up.
//
//   <button data-schedule="away">        opens and closes it ("away home": both)
//   <section data-schedule-panel="away" hidden>   (with a [data-schedule-close])
// =============================================================================

const PANEL = "[data-schedule-panel]";

const buttonsFor = (root: ParentNode, panel: HTMLElement) => root.querySelectorAll<HTMLElement>(`[data-schedule~="${panel.dataset.schedulePanel}"]`);

function show(root: ParentNode, panel: HTMLElement, open: boolean) {
  // Focus inside a panel that closes goes back to what opened it, not to the page.
  const hadFocus = !open && panel.contains(document.activeElement);
  panel.hidden = !open;
  const buttons = buttonsFor(root, panel);
  for (const button of buttons) if (button.hasAttribute("aria-expanded")) button.setAttribute("aria-expanded", String(open));
  if (hadFocus) buttons[0]?.focus({ preventScroll: true });
}

/** Closes whichever schedule is open. False when none was. */
export function closeSchedules(root: ParentNode | null): boolean {
  const open = [...(root?.querySelectorAll<HTMLElement>(`${PANEL}:not([hidden])`) ?? [])];
  for (const panel of open) show(root!, panel, false);
  return open.length > 0;
}

/** Listens for the clicks that open and close them. Answers with how to stop. */
export function attachSchedules(root: HTMLElement): () => void {
  const onClick = (event: MouseEvent) => {
    const target = event.target as Element | null;
    const button = target?.closest<HTMLElement>("[data-schedule]");
    if (button) {
      const panels = (button.dataset.schedule ?? "").split(" ").flatMap((side) => root.querySelector<HTMLElement>(`[data-schedule-panel="${side}"]`) ?? []);
      const open = panels.some((panel) => panel.hidden);
      closeSchedules(root);
      if (open) for (const panel of panels) show(root, panel, true);
      return;
    }
    // Its ×, or anywhere else on the board.
    if (target?.closest("[data-schedule-close]") || !target?.closest(PANEL)) closeSchedules(root);
  };
  root.addEventListener("click", onClick);
  return () => root.removeEventListener("click", onClick);
}
