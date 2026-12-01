import type { Metadata } from "next";
import { signInEmail } from "@/lib/email/signInEmail";

export const metadata: Metadata = { title: "Sample sign-in email: StatCast styleguide" };

// The sign-in email as an inbox would show it, with a fake link.
export default function SampleEmailPage() {
  const email = signInEmail("https://thestatcast.com/api/auth/magic-link/verify?token=sample");
  return (
    <main className="mx-auto w-full max-w-[720px] px-gutter py-block">
      <p className="text-slate">From: StatCast &lt;team@updates.thestatcast.com&gt;</p>
      <p className="mt-1 text-title">{email.subject}</p>
      <iframe title="The sign-in email" srcDoc={email.html} className="mt-6 h-[520px] w-full rounded-tile border border-rule bg-page" />
    </main>
  );
}
