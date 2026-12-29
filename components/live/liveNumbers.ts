import { STAT_LABELS, lineText, type Stat } from "@/lib/live/stats/box";
import { barText, lineLabel, type LiveView } from "@/lib/live/stats/view";

// =============================================================================
// Writes the feed's numbers to the board (Jed, Dec 29): straight to the DOM, as
// the voice step does, so nothing renders during a game and opening a tile
// costs the same. Never on the voice path: a timer calls it (./useLiveNumbers.ts).
//   [data-tonight="rest"]   a resting tile's short line, shown where there's room
//   [data-tonight="open"]   everything the feed has, on the open tile
// =============================================================================

const SHORT: readonly Stat[] = ["pts", "reb", "ast", "pf"];

export type Shown = { view: LiveView | null; since: number; lost: boolean; names: { home: string; away: string } };

/** The tiles whose open face now says something else, so the board measures them again. */
export function writeNumbers(root: ParentNode, { view, since, lost, names }: Shown): HTMLElement[] {
  const bar = root.querySelector<HTMLElement>("[data-live-stats]");
  if (bar) {
    const said = barText(view, names, since, lost);
    put(bar.querySelector("[data-score]"), said.score);
    put(bar.querySelector("[data-note]"), said.note);
    bar.toggleAttribute("data-warn", said.warn);
    bar.title = view?.state === "ok" ? view.missing.join(", ") : "";
  }
  const changed: HTMLElement[] = [];
  const label = view?.state === "ok" ? lineLabel(view, since) : "";
  for (const el of root.querySelectorAll<HTMLElement>("[data-tonight]")) {
    const tile = el.closest<HTMLElement>("[data-player]");
    const line = view?.state === "ok" ? view.lines[tile?.dataset.player ?? ""] : undefined;
    if (el.dataset.tonight === "rest") {
      // Whole numbers only: what doesn't fit on the line wraps out of sight, never half a stat.
      const parts = line ? SHORT.flatMap((stat) => (line[stat] === undefined ? [] : [`${line[stat]} ${STAT_LABELS[stat]}`])) : [];
      putParts(el, parts.length ? [label, ...parts] : []);
      continue;
    }
    if (put(el, line ? `${label}: ${lineText(line)}` : "") && tile) changed.push(tile);
  }
  return changed;
}

function put(el: Element | null, text: string): boolean {
  if (!el || el.textContent === text) return false;
  el.textContent = text;
  return true;
}

function putParts(el: HTMLElement, parts: string[]) {
  if (el.childElementCount === parts.length && parts.every((part, i) => el.children[i].textContent === part)) return;
  el.replaceChildren(...parts.map((part) => Object.assign(document.createElement("span"), { textContent: part })));
}

/**
 * On an uploaded board a resting tile's line goes in the space its own words
 * leave at the bottom, or isn't shown: it never covers anything.
 */
export function fitNumbers(root: ParentNode) {
  const faces = [...root.querySelectorAll<HTMLElement>("[data-tonight='rest'][data-spare]")];
  const range = document.createRange();
  const room = faces.map((el) => {
    const face = el.parentElement!;
    const box = face.getBoundingClientRect();
    if (!el.textContent || !box.height) return false;
    let low = box.top;
    for (const child of face.children) {
      if (child === el) continue;
      range.selectNodeContents(child);
      for (const rect of range.getClientRects()) if (rect.width && rect.height) low = Math.max(low, rect.bottom);
    }
    return box.bottom - low >= Number(el.dataset.spare);
  });
  faces.forEach((el, i) => el.toggleAttribute("data-fits", room[i]));
}
