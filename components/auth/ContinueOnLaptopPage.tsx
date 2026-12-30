"use client";

import { useEffect, useState } from "react";
import { ContinueOnLaptop } from "@/components/auth/ContinueOnLaptop";
import { authClient } from "@/lib/auth/client";
import { continueOnLaptopHref } from "@/lib/nav";

/**
 * The phone's continue page, wired up: on arrival it asks the server for the
 * "Continue on your laptop" email (lib/server/laptopHandoff.ts), which sends
 * once per phone session however often this page loads. `again`: Home's "Send
 * to my laptop" (Jed, Dec 30), which asks for a fresh one.
 */
// One request per page load, even when React runs the effect twice (development's
// Strict Mode): the server sends once per session anyway, but two requests at
// once would race for that one email.
let request: Promise<boolean> | null = null;
function askForEmail(next: string, again: boolean): Promise<boolean> {
  request ??= authClient
    .$fetch("/laptop-handoff/send", { method: "POST", body: { next, again } })
    .then(({ error }) => !error)
    .catch(() => false)
    .then((ok) => {
      // A failure is forgotten, so the next visit asks again.
      if (!ok) request = null;
      return ok;
    });
  return request;
}

export function ContinueOnLaptopPage({ email, next, pageUrl, again = false }: { email: string; next: string; pageUrl: string; again?: boolean }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    void askForEmail(next, again).then((ok) => {
      if (live) setFailed(!ok);
      // Asked and answered: a reload of this address shouldn't send another.
      if (ok && again) window.history.replaceState(null, "", continueOnLaptopHref(next));
    });
    return () => {
      live = false;
    };
  }, [next, again]);
  return <ContinueOnLaptop email={email} pageUrl={pageUrl} lookAroundHref={next} emailFailed={failed} />;
}
