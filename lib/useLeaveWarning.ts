import { useEffect } from "react";

/** Asks before a page with unsaved changes is left: closing the tab, any link on the page, and the browser's Back (Jed, Dec 30). `leaving`: we're the ones going. */
export function useLeaveWarning(unsaved: boolean, question: string, leaving?: { readonly current: boolean }) {
  useEffect(() => {
    if (!unsaved) return;
    const onUnload = (event: BeforeUnloadEvent) => {
      if (!leaving?.current) event.preventDefault();
    };
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      const newTab = event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0 || link?.getAttribute("target") === "_blank";
      if (!link || newTab || leaving?.current || window.confirm(question)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    // Back and Forward inside the app load no page, so only the browser's navigation event hears them (Chrome and Edge have it).
    const onNavigate = (event: Event) => {
      if ((event as Event & { navigationType?: string }).navigationType !== "traverse" || !event.cancelable || leaving?.current || window.confirm(question))
        return;
      event.preventDefault();
    };
    const { navigation } = window as Window & { navigation?: EventTarget };
    navigation?.addEventListener("navigate", onNavigate);
    window.addEventListener("beforeunload", onUnload);
    // Before the link's own handler hears it.
    document.addEventListener("click", onClick, true);
    return () => {
      navigation?.removeEventListener("navigate", onNavigate);
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [unsaved, question, leaving]);
}
