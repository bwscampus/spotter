"use client";

import { useEffect, useState } from "react";
import { ContinueOnLaptop } from "@/components/auth/ContinueOnLaptop";
import { authClient } from "@/lib/auth/client";

/**
 * The phone's continue page, wired up: on arrival it asks the server for the
 * "Continue on your laptop" email (lib/server/laptopHandoff.ts), which sends
 * once per phone session however often this page loads.
 */
// One request per page load, even when React runs the effect twice (development's
// Strict Mode): the server sends once per session anyway, but two requests at
// once would race for that one email.
let request: Promise<boolean> | null = null;
function askForEmail(next: string): Promise<boolean> {
  request ??= authClient
    .$fetch("/laptop-handoff/send", { method: "POST", body: { next } })
    .then(({ error }) => !error)
    .catch(() => false)
    .then((ok) => {
      // A failure is forgotten, so the next visit asks again.
      if (!ok) request = null;
      return ok;
    });
  return request;
}

export function ContinueOnLaptopPage({ email, next, pageUrl }: { email: string; next: string; pageUrl: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    void askForEmail(next).then((ok) => live && setFailed(!ok));
    return () => {
      live = false;
    };
  }, [next]);
  return <ContinueOnLaptop email={email} pageUrl={pageUrl} lookAroundHref={next} emailFailed={failed} />;
}
