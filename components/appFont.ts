import { Atkinson_Hyperlegible_Next, IBM_Plex_Mono, IBM_Plex_Sans, IBM_Plex_Sans_Condensed } from "next/font/google";

/**
 * The dashboard's faces (docs/legacy/UI_STYLE.md): Plex Sans for text, Plex Mono for
 * jersey numbers, scores, counts, dates and ids. next/font downloads them at
 * build time and serves them from Spotter's own domain, so nothing is fetched
 * from Google at game time. They are CSS variables only, applied by the .dash
 * class, so neither reaches the live screen or its stage.
 */
export const plexSans = IBM_Plex_Sans({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-plex-sans",
  fallback: ["system-ui", "sans-serif"],
});

export const plexMono = IBM_Plex_Mono({
  // 700 is for the new look's key caps and number labels.
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-plex-mono",
  fallback: ["ui-monospace", "monospace"],
});

/** The new look's headings and black bands (docs/DESIGN_HANDOFF.md). */
export const plexCondensed = IBM_Plex_Sans_Condensed({
  weight: ["600", "700"],
  subsets: ["latin"],
  variable: "--font-plex-cond",
  fallback: ["system-ui", "sans-serif"],
  // Not preloaded yet: the root layout would preload it on every page, the old
  // screens and the live screen included, and none of those use it. Turn this
  // on when the public pages move to the new look (build phase 3).
  preload: false,
});

/**
 * All text on the new board. One variable font covers every weight. It is not
 * preloaded on every page: only the board and the pages that preview it use it.
 */
export const boardFont = Atkinson_Hyperlegible_Next({
  subsets: ["latin"],
  variable: "--font-atkinson",
  fallback: ["system-ui", "sans-serif"],
  preload: false,
});
