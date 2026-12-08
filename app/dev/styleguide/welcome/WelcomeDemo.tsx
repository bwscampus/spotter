"use client";

import { WelcomeForm } from "@/components/onboarding/WelcomeForm";

// Fake save: nothing is stored. A name with "fail" in it shows the save error.
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function WelcomeDemo({ initialName, nameOnly }: { initialName?: string; nameOnly?: boolean }) {
  return (
    <WelcomeForm
      initialName={initialName}
      nameOnly={nameOnly}
      actions={{
        save: async (answers) => {
          await wait(500);
          return { ok: !answers.name.includes("fail") };
        },
      }}
    />
  );
}
