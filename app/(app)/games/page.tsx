import type { Metadata } from "next";
import { Suspense } from "react";
import { MotionRoot } from "@/components/ds/MotionRoot";
import { ScheduledFromQuery } from "@/components/game/ScheduledNote";
import { Placeholder } from "@/components/shell/Placeholder";

export const metadata: Metadata = { title: "Games" };

/** The Games tab: still a placeholder, plus the brief "Scheduled for …" line after Create Game's Schedule (Jed, Dec 2). */
export default function GamesPage() {
  return (
    <>
      <Suspense fallback={null}>
        <MotionRoot>
          <ScheduledFromQuery />
        </MotionRoot>
      </Suspense>
      <Placeholder title="Games" />
    </>
  );
}
