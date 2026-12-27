import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { drawnAt } from "@/lib/teams";
import { HomeSample } from "./HomeSample";

export const metadata: Metadata = { title: "Sample Home: StatCast styleguide" };

async function Demo() {
  await connection();
  return <HomeSample now={drawnAt()} />;
}

// Home with made-up data. ?state=new (a brand-new account) | none (no scheduled games); without it, a busy account.
export default function SampleHomePage() {
  return (
    <Suspense fallback={null}>
      <Demo />
    </Suspense>
  );
}
