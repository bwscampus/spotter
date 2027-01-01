import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { drawnAt } from "@/lib/teams";
import { CreateGameDemo } from "./CreateGameDemo";

export const metadata: Metadata = { title: "Sample Create game: StatCast styleguide" };

async function Demo() {
  await connection();
  return <CreateGameDemo now={drawnAt()} />;
}

// Create Game with made-up teams. ?state=one|picked|edit|neutral|sports|none|new opens on that view.
export default function SampleCreateGamePage() {
  return (
    <Suspense fallback={null}>
      <Demo />
    </Suspense>
  );
}
