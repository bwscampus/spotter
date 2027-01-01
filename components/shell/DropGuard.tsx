"use client";

import { useEffect } from "react";

/**
 * A file let go on a page that isn't taking one: nothing happens. Left alone,
 * the browser opens the file in place of the page, which in the middle of a
 * game would be the board (Dec 30). A page with an upload box takes it
 * instead (components/ds/Boxes.tsx).
 */
export function DropGuard() {
  useEffect(() => {
    const hold = (event: DragEvent) => {
      if (event.defaultPrevented || !event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "none";
    };
    window.addEventListener("dragover", hold);
    window.addEventListener("drop", hold);
    return () => {
      window.removeEventListener("dragover", hold);
      window.removeEventListener("drop", hold);
    };
  }, []);
  return null;
}
