"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { buttonClass } from "@/components/ds/Button";
import { SHOW_LINE_AFTER_MS } from "@/components/ds/Spinner";
import { Working } from "@/components/ds/Working";
import type { StartResult } from "@/lib/startGame";
import { STARTING_GAME } from "@/lib/waiting";

// =============================================================================
// Start game's stop between the button and the live screen (Phase 5): asks
// the server once to start the game, then replaces this page with where it
// went, so Back never starts it again. A GET never changes anything, so a
// link prefetched on Home or Games starts nothing.
// =============================================================================

export function StartGame({
  request,
  back,
  start,
}: {
  request: { game: string } | { homeId: string; awayId: string; neutral: boolean };
  back: string;
  start: (input: unknown, back: string) => Promise<StartResult>;
}) {
  const router = useRouter();
  const asked = useRef(false);
  const [error, setError] = useState<string | null>(null);
  // A quick start shows nothing; a slow one the calm loading line (Jed, Dec 1).
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SHOW_LINE_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    start({ ...request, timeZone }, back)
      .then((result) => (result.ok ? router.replace(result.goTo) : setError(result.message)))
      .catch(() => setError("The game didn't start. Check your connection and try again."));
  }, [request, back, start, router]);

  return (
    <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-block pb-block">
      {error ? (
        <>
          <h1 className="text-hero font-light">The game didn&apos;t start</h1>
          <p role="alert" className="mt-4 text-lead text-slate">
            {error}
          </p>
          <a href="/games" className={buttonClass("primary", "mt-block min-h-12 px-6")}>
            Open Games
          </a>
        </>
      ) : slow ? (
        <Working {...STARTING_GAME} />
      ) : null}
    </main>
  );
}
