import type { Metadata } from "next";
import { Suspense } from "react";
import { PageFrame } from "@/components/shell/PageFrame";
import { WelcomeDemo } from "./WelcomeDemo";

export const metadata: Metadata = { title: "Sample onboarding: StatCast styleguide" };

// Reading the address is request data: under Cache Components it waits inside Suspense.
async function WithOptions({ searchParams }: { searchParams: PageProps<"/dev/styleguide/welcome">["searchParams"] }) {
  const { name, invite } = await searchParams;
  return <WelcomeDemo initialName={name === "empty" ? "" : "Dana Ruiz"} nameOnly={invite === "1"} />;
}

// Onboarding screen 1 with a fake save. ?name=empty is an email-link sign-up
// (no Google name); ?invite=1 is the booth partner's name-only version.
export default function SampleWelcomePage({ searchParams }: PageProps<"/dev/styleguide/welcome">) {
  return (
    <PageFrame>
      <main className="flex flex-1 items-center justify-center px-gutter py-12">
        <Suspense fallback={<WelcomeDemo initialName="Dana Ruiz" />}>
          <WithOptions searchParams={searchParams} />
        </Suspense>
      </main>
    </PageFrame>
  );
}
