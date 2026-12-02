"use client";

import { useState } from "react";
import { Button } from "@/components/ds/Button";
import { HowHeardForm } from "@/components/onboarding/HowHeardForm";
import { cleanHowHeard, type CleanHowHeard } from "@/lib/onboarding";

// Fake save: nothing is stored. Typing "fail" shows the save error. Once
// saved, the demo shows what the database would keep, with a way back.
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function HowHeardDemo() {
  const [saved, setSaved] = useState<CleanHowHeard | null>(null);
  const [round, setRound] = useState(0);
  if (saved) {
    return (
      <div className="w-full max-w-[840px]">
        <p className="text-lead">
          Saved how_heard = {saved.heard ?? "null"}, how_heard_which = {saved.which === null ? "null" : `"${saved.which}"`}. The real page goes on to Home.
        </p>
        <Button
          className="mt-6"
          variant="quiet"
          onClick={() => {
            setSaved(null);
            setRound((r) => r + 1);
          }}
        >
          Try it again
        </Button>
      </div>
    );
  }
  return (
    <HowHeardForm
      key={round}
      actions={{
        save: async (answer) => {
          await wait(500);
          if (answer.which.includes("fail")) return { ok: false };
          setSaved(cleanHowHeard(answer));
          return { ok: true };
        },
      }}
    />
  );
}
