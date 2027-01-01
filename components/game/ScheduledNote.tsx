"use client";

import { CalendarCheck } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { startLabel } from "@/lib/createGame";
import { presets } from "@/lib/motion/presets";

/** How long "Scheduled for …" stays on the Games tab after Schedule game (Jed, Dec 2: "popps up briefly"). */
export const SCHEDULED_NOTE_MS = 4000;

const subscribeNever = () => () => {};

/**
 * The brief line Games shows after Create Game's Schedule: "Scheduled for
 * Fri, Dec 4, 7:00 PM", in the announcer's own time zone. It fades on its own.
 */
export function ScheduledNote({ startsAt, onGone }: { startsAt: string | null; onGone?: () => void }) {
  const [shown, setShown] = useState(true);
  // The announcer's own day and hour, which only the browser knows: the server draws nothing.
  const here = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
  useEffect(() => {
    if (!startsAt) return;
    const timer = setTimeout(() => setShown(false), SCHEDULED_NOTE_MS);
    return () => clearTimeout(timer);
  }, [startsAt]);
  const at = startsAt ? new Date(startsAt) : null;
  const valid = at && !Number.isNaN(at.getTime());
  return (
    <div className="pointer-events-none fixed inset-x-0 top-24 z-30 flex justify-center">
      <AnimatePresence onExitComplete={onGone}>
        {here && valid && shown ? (
          <motion.p
            key="scheduled"
            role="status"
            variants={presets.rise}
            initial="hidden"
            animate="shown"
            exit="exit"
            className="frosted-strong flex items-center gap-3 rounded-pill px-6 py-3 text-ink"
          >
            <CalendarCheck aria-hidden="true" className="size-5 text-azure" />
            Scheduled for {startLabel(at)}
          </motion.p>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/** The note for `?scheduled=<ISO time>`, which it takes out of the address once it has faded, so a reload doesn't show it again. */
export function ScheduledFromQuery() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  return <ScheduledNote startsAt={params.get("scheduled")} onGone={() => router.replace(pathname, { scroll: false })} />;
}
