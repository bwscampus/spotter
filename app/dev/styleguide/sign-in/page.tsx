import type { Metadata } from "next";
import { Suspense } from "react";
import { PageFrame } from "@/components/shell/PageFrame";
import { SignInDemo } from "./SignInDemo";

export const metadata: Metadata = { title: "Sample Sign-In: StatCast styleguide" };

// Reading the address is request data: under Cache Components it waits inside Suspense.
async function WithNotice({ searchParams }: { searchParams: PageProps<"/dev/styleguide/sign-in">["searchParams"] }) {
  const { notice, variant } = await searchParams;
  return (
    <SignInDemo
      notice={notice === "expired" ? "That link has expired or was already used. Send a new one." : undefined}
      variant={variant === "phone" || variant === "safari" ? variant : "laptop"}
    />
  );
}

// The Sign-In screen with fake actions. ?notice=expired shows the expired-link line;
// ?variant=phone or ?variant=safari shows those versions.
export default function SampleSignInPage({ searchParams }: PageProps<"/dev/styleguide/sign-in">) {
  return (
    <PageFrame>
      <main className="flex flex-1 items-center justify-center px-gutter py-section">
        <Suspense fallback={<SignInDemo />}>
          <WithNotice searchParams={searchParams} />
        </Suspense>
      </main>
    </PageFrame>
  );
}
