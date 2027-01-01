import { OFFLINE } from "@/lib/uploadWhy";
import { SIGNED_OUT_NOTE } from "@/lib/usage/limits";

// =============================================================================
// Why a save didn't go through, for a screen whose save only answers yes or no
// (a server action: signed out, it never reaches the action at all). No wifi
// and signed out are the two an announcer can fix, and "Try again" fixes
// neither. Asked only once a save has already failed.
// =============================================================================

/** The line to show: no internet, signed out, or `otherwise`. */
export async function whyNotSaved(otherwise: string): Promise<string> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return OFFLINE;
  try {
    const response = await fetch("/api/auth/get-session", { cache: "no-store", credentials: "same-origin" });
    if (response.ok && (await response.json()) === null) return SIGNED_OUT_NOTE;
  } catch {
    // The server can't be reached either way.
  }
  return otherwise;
}
