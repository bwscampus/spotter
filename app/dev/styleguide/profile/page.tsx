import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { drawnAt } from "@/lib/teams";
import { ProfileDemo } from "./ProfileDemo";

export const metadata: Metadata = { title: "Sample profile window: StatCast styleguide" };

async function Demo() {
  await connection();
  return <ProfileDemo now={drawnAt()} />;
}

// The profile window, open, with made-up data. ?section=Analytics|Personalization|Notifications|Subscription; ?state=loading.
export default function SampleProfilePage() {
  return (
    <Suspense fallback={null}>
      <Demo />
    </Suspense>
  );
}
