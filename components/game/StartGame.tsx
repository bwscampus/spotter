"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button, buttonClass } from "@/components/ds/Button";
import { SHOW_LINE_AFTER_MS } from "@/components/ds/Spinner";
import { Working } from "@/components/ds/Working";
import { startQuestion } from "@/lib/games";
import { START_ERRORS, type StartResult } from "@/lib/startGame";
import { STARTING_GAME } from "@/lib/waiting";
import { whyNotSaved } from "@/lib/whyNotSaved";

// =============================================================================
// Start game's stop between the button and the live screen (Phase 5): asks
// the server once to start the game, then replaces this page with where it
// went, so Back never starts it again. A GET never changes anything, so a
// link prefetched on Home or Games starts nothing. A scheduled game that isn't
// today's is asked about first (Jed, Dec 30), however its link was reached.
// =============================================================================

const subscribeNever = () => () => {};

export function StartGame({
  request,
  back,
  start,
  startsAt = null,
}: {
  request: { game: string } | { homeId: string; awayId: string; neutral: boolean };
  back: string;
  start: (input: unknown, back: string) => Promise<StartResult>;
  /** The scheduled game's start time, when "Start it now?" hasn't been answered yet. */
  startsAt?: string | null;
}) {
  const router = useRouter();
  const asked = useRef(false);
  const [yes, setYes] = useState(false);
  // The browser's own day decides, so nothing starts until it has said: undefined on the server.
  const question = useSyncExternalStore(
    subscribeNever,
    () => (startsAt ? startQuestion({ startsAt }, Date.now()) : null),
    () => undefined,
  );
  const go = yes || question === null;
  const [error, setError] = useState<string | null>(null);
  // A quick start shows nothing; a slow one the calm loading line (Jed, Dec 1).
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!go) return;
    const timer = setTimeout(() => setSlow(true), SHOW_LINE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [go]);

  useEffect(() => {
    if (!go || asked.current) return;
    asked.current = true;
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    start({ ...request, timeZone }, back)
      .then((result) => (result.ok ? router.replace(result.goTo) : setError(result.message)))
      .catch(async () => setError(await whyNotSaved(START_ERRORS.unreadable)));
  }, [go, request, back, start, router]);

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
      ) : question && !yes ? (
        <>
          <h1 className="text-hero font-light text-balance">{question}</h1>
          <p className="mt-4 text-lead text-slate">Once it starts, it&apos;s live until you end it.</p>
          <div className="mt-block flex flex-wrap items-center gap-4">
            <Button onClick={() => setYes(true)}>Start it now</Button>
            <a href="/games" className={buttonClass("glass")}>
              Not now
            </a>
          </div>
        </>
      ) : slow ? (
        <Working {...STARTING_GAME} />
      ) : null}
    </main>
  );
}
