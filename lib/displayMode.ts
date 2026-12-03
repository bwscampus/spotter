// =============================================================================
// Light or Night booth (SPEC, Top-Right Corner Profile: "a dimmer, warmer
// 'Night booth' tone"; Jed, Dec 2: saved on the account and remembered by the
// browser). Night booth is `data-mode="night"` on <html>; every design token
// changes with it (app/globals.css).
// =============================================================================

export type DisplayMode = "light" | "night";

/** Where the browser remembers the mode, so the next page draws in it before anything paints. */
export const MODE_KEY = "statcast.mode";

export function isDisplayMode(value: unknown): value is DisplayMode {
  return value === "light" || value === "night";
}

/** Puts the mode on the page at once and remembers it in this browser. */
export function applyMode(mode: DisplayMode): void {
  const html = document.documentElement;
  if (mode === "night") html.dataset.mode = "night";
  else delete html.dataset.mode;
  try {
    window.localStorage.setItem(MODE_KEY, mode);
  } catch {
    // Private windows: the page still changes; the account remembers it.
  }
}

/** The mode this browser remembers, or null. */
export function rememberedMode(): DisplayMode | null {
  try {
    const value = window.localStorage.getItem(MODE_KEY);
    return isDisplayMode(value) ? value : null;
  } catch {
    return null;
  }
}

/**
 * Runs in <head> before the page paints (app/layout.tsx), so a Night booth page
 * never flashes light first. Kept tiny and free of anything it could throw on.
 */
export const NO_FLASH_SCRIPT = `try{if(localStorage.getItem(${JSON.stringify(MODE_KEY)})==="night")document.documentElement.dataset.mode="night"}catch(e){}`;
