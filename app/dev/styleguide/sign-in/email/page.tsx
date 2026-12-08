import type { Metadata } from "next";
import { continueEmail } from "@/lib/email/continueEmail";
import { signInEmail } from "@/lib/email/signInEmail";
import { Suspense } from "react";

export const metadata: Metadata = { title: "Sample sign-in email: StatCast styleguide" };

async function Email({ searchParams }: { searchParams: PageProps<"/dev/styleguide/sign-in/email">["searchParams"] }) {
  const { kind } = await searchParams;
  const email =
    kind === "continue"
      ? continueEmail("https://test.thestatcast.com/continue?token=sample")
      : signInEmail("https://thestatcast.com/api/auth/magic-link/verify?token=sample");
  return (
    <>
      <p className="text-slate">From: StatCast &lt;team@updates.thestatcast.com&gt;</p>
      <p className="mt-1 text-title">{email.subject}</p>
      <iframe title="The sign-in email" srcDoc={email.html} className="mt-6 h-[520px] w-full rounded-tile border border-rule bg-page" />
    </>
  );
}

// An email as an inbox would show it, with a fake link. ?kind=continue shows "Continue on your laptop".
export default function SampleEmailPage({ searchParams }: PageProps<"/dev/styleguide/sign-in/email">) {
  return (
    <main className="mx-auto w-full max-w-[720px] px-gutter py-block">
      <Suspense>
        <Email searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
