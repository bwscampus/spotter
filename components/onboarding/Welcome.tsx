"use client";

import { useRouter } from "next/navigation";
import { saveWelcome } from "@/app/(auth)/welcome/actions";
import { WelcomeForm } from "./WelcomeForm";

/** Welcome wired to the server: once saved, on to where the person was going. */
export function Welcome({ initialName, next, nameOnly }: { initialName: string; next: string; nameOnly: boolean }) {
  const router = useRouter();
  return (
    <WelcomeForm
      initialName={initialName}
      nameOnly={nameOnly}
      actions={{
        save: async (answers, how) => {
          try {
            const result = await saveWelcome(answers, next, how);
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
