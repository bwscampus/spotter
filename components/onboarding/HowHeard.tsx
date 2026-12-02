"use client";

import { useRouter } from "next/navigation";
import { saveHowHeardAnswer } from "@/app/(auth)/welcome/how-heard/actions";
import { HowHeardForm } from "./HowHeardForm";

/** Screen 2 wired to the server: once saved, on to where the person was going. */
export function HowHeard({ next }: { next: string }) {
  const router = useRouter();
  return (
    <HowHeardForm
      actions={{
        save: async (answer) => {
          try {
            const result = await saveHowHeardAnswer(answer, next);
            if (result.ok) router.replace(result.goTo);
            return { ok: result.ok };
          } catch {
            // The server couldn't be reached.
            return { ok: false };
          }
        },
      }}
    />
  );
}
