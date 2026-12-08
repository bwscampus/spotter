"use client";

import { useRouter } from "next/navigation";
import { saveWelcome } from "@/app/(auth)/welcome/actions";
import { goFresh } from "@/lib/goFresh";
import { endsOnboarding } from "@/lib/onboarding";
import { useLeave } from "./useLeave";
import { WelcomeForm } from "./WelcomeForm";

/**
 * Welcome wired to the server: once saved, on to where the person was going.
 * When that's the end of onboarding (Not now, or a booth partner's name), the
 * screen leaves first; Continue to screen 2 swaps straight over (Jed, Dec 1).
 */
export function Welcome({ initialName, next, nameOnly }: { initialName: string; next: string; nameOnly: boolean }) {
  const router = useRouter();
  const [scope, leave] = useLeave();
  return (
    <div ref={scope} className="flex w-full justify-center">
      <WelcomeForm
        initialName={initialName}
        nameOnly={nameOnly}
        actions={{
          save: async (answers, how) => {
            try {
              const result = await saveWelcome(answers, next, how);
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
