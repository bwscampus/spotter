"use client";

import { SignInForm } from "@/components/auth/SignInForm";

// Fake actions: nothing is sent. An address with "fail" in it shows the send error.
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function SignInDemo({ notice }: { notice?: string }) {
  return (
    <SignInForm
      notice={notice}
      actions={{
        google: async () => {
          await wait(400);
          return { ok: false };
        },
        sendLink: async (email) => {
          await wait(500);
          return { ok: !email.includes("fail") };
        },
      }}
    />
  );
}
