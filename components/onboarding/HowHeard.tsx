"use client";

import { useRouter } from "next/navigation";
import { saveHowHeardAnswer } from "@/app/(auth)/welcome/how-heard/actions";
import { goFresh } from "@/lib/goFresh";
import { endsOnboarding } from "@/lib/onboarding";
import { useLeave } from "./useLeave";
import { HowHeardForm } from "./HowHeardForm";

/** Screen 2 wired to the server: once saved, the screen leaves (Jed, Dec 1) and the page goes on to where the person was going. */
export function HowHeard({ next }: { next: string }) {
  const router = useRouter();
  const [scope, leave] = useLeave();
  return (
    <div ref={scope} className="flex w-full justify-center">
      <HowHeardForm
        actions={{
          save: async (answer) => {
            try {
              const result = await saveHowHeardAnswer(answer, next);
              if (result.ok) {
                if (endsOnboarding(result.goTo)) {
                  await leave();
                  goFresh(result.goTo);
                } else router.replace(result.goTo);
              }
              return { ok: result.ok };
            } catch {
              // The server couldn't be reached.
              return { ok: false };
            }
          },
        }}
      />
    </div>
  );
}
