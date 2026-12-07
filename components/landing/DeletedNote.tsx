"use client";

import { useEffect, useState } from "react";

// "Your account was deleted." on the landing page after Delete my account
// (/?deleted=1). Read in the browser, so the page itself stays static; the
// address loses the ?deleted=1 so a reload doesn't say it again.

export function DeletedNote() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("deleted") !== "1") return;
    url.searchParams.delete("deleted");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from the address, after hydration
    setShown(true);
  }, []);
  if (!shown) return null;
  return (
    <p role="status" className="frosted-strong fixed top-6 left-1/2 z-50 -translate-x-1/2 rounded-pill px-6 py-3 text-ink">
      Your account was deleted.
    </p>
  );
}
