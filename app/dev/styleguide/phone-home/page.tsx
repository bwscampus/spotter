import type { Metadata } from "next";
import { AppHeader } from "@/components/shell/AppHeader";
import { PageFrame } from "@/components/shell/PageFrame";
import { Placeholder } from "@/components/shell/Placeholder";

export const metadata: Metadata = { title: "Sample Home header: StatCast styleguide" };

// The signed-in header with a fake account: one row on a laptop, two on a phone (no Create game).
export default function SamplePhoneHomePage() {
  return (
    <PageFrame header={<AppHeader account={{ initials: "DR", email: "dana.reyes@example.com", mode: "light" }} />}>
      <Placeholder title="Home" />
    </PageFrame>
  );
}
