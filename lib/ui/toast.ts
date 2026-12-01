// =============================================================================
// How long each kind of toast stays (docs/DESIGN_HANDOFF.md, X-System).
// An error never leaves by itself: the person has to read it and dismiss it.
// =============================================================================

export type ToastKind = "success" | "error" | "info" | "undo";

/** Milliseconds on screen, or null for "stays until dismissed". */
export const TOAST_MS: Record<ToastKind, number | null> = {
  success: 4000,
  info: 4000,
  undo: 6000,
  error: null,
};

/** The live board's own toast ("Closed #22 CASTELLANO…"), bottom center of the board. */
export const BOARD_TOAST_MS = 3000;
