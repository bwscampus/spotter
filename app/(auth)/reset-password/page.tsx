import type { Metadata } from "next";
import { ButtonLink } from "@/components/ds/Button";
import { SIGN_IN_PATH } from "@/lib/nav";

export const metadata: Metadata = { title: "Reset your password" };

// The old app emailed links to this address, and TECH_RULES says it never moves.
// Passwords are gone (SPEC, Sign-In Screen), so it points to sign-in (Jed, Dec 1).
export default function OldLinkPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-gutter py-section">
      <div className="w-full max-w-[440px]">
        <h1 className="text-heading font-light">Passwords are gone</h1>
        <p className="mt-4 text-lead text-slate">Sign in with Google or an email link.</p>
        <ButtonLink href={SIGN_IN_PATH} className="mt-10">
          Sign in
        </ButtonLink>
      </div>
    </main>
  );
}
