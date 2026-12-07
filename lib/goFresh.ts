/**
 * Leaves onboarding with a full page load. Next keeps what a link's prefetch
 * answered, and during onboarding every signed-in page answers "back to the
 * screen that's due": a client-side move would reuse that and go nowhere (Jed,
 * Dec 7: "Nothing happens after I press yes"). Links prefetch only in production.
 */
export function goFresh(to: string): void {
  window.location.replace(to);
}
