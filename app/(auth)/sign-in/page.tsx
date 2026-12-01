import type { Metadata } from "next";
import { Suspense } from "react";
import { SignIn } from "@/components/auth/SignIn";
import { HOME_PATH, safeNext } from "@/lib/nav";

export const metadata: Metadata = { title: "Sign in" };

// What the person sees when an emailed link or Google comes back without signing them in.
const NOTICES: Record<string, string> = {
  link: "That link has expired or was already used. Send a new one.",
  google: "Google sign-in didn't finish. Try again.",
};

// The address is request data: under Cache Components it's read inside Suspense.
async function WithAddress({ searchParams }: { searchParams: PageProps<"/sign-in">["searchParams"] }) {
  const params = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return <SignIn next={safeNext(one(params.next))} notice={NOTICES[one(params.failed) ?? ""]} />;
}

/** The Sign-In screen (SPEC, Sign-In Screen). proxy.ts sends a signed-in visitor on instead. */
export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <main className="flex flex-1 items-center justify-center px-gutter py-section">
      <Suspense fallback={<SignIn next={HOME_PATH} />}>
        <WithAddress searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
