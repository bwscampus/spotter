import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import type { SignInVariant } from "@/components/auth/SignInForm";
import { SignIn } from "@/components/auth/SignIn";
import { visitorFromHeaders } from "@/lib/device";
import { HOME_PATH, safeNext } from "@/lib/nav";

export const metadata: Metadata = { title: "Sign in" };

// What the person sees when an emailed link or Google comes back without signing them in.
const NOTICES: Record<string, string> = {
  link: "That link has expired or was already used. Send a new one.",
  google: "Google sign-in didn't finish. Try again.",
  handoff: "That laptop link has expired or was already used. Sign in here instead.",
};

// The address is request data: under Cache Components it's read inside Suspense.
async function WithAddress({ searchParams }: { searchParams: PageProps<"/sign-in">["searchParams"] }) {
  const [params, requestHeaders] = await Promise.all([searchParams, headers()]);
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const visitor = visitorFromHeaders(requestHeaders);
  const variant: SignInVariant = visitor.device === "phone" ? "phone" : visitor.verdict === "safari" ? "safari" : "laptop";
  return <SignIn next={safeNext(one(params.next))} notice={NOTICES[one(params.failed) ?? ""]} variant={variant} />;
}

/** The Sign-In screen (SPEC, Sign-In Screen). proxy.ts sends a signed-in visitor on instead. */
export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <main className="flex flex-1 items-center justify-center px-gutter py-section">
      <Suspense fallback={<SignIn next={HOME_PATH} variant="laptop" />}>
        <WithAddress searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
