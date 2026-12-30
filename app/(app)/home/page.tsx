import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { HomePage } from "@/components/home/HomePage";
import { ADD_TEAM_PATH, CREATE_GAME_PATH, GAMES_PATH, SEND_TO_LAPTOP_PATH } from "@/lib/nav";
import { getViewer } from "@/lib/server/auth";
import { homeData } from "@/lib/server/repo/home";
import { foundingOf } from "@/lib/server/repo/promo";
import { drawnAt } from "@/lib/teams";

export const metadata: Metadata = { title: "Home" };

const LINKS = { addTeam: ADD_TEAM_PATH, createGame: CREATE_GAME_PATH, games: GAMES_PATH, sendToLaptop: SEND_TO_LAPTOP_PATH };

async function HomeForViewer() {
  await connection();
  const viewer = await getViewer();
  // proxy.ts sends a signed-out visitor to sign-in first, so this is only a backstop.
  if (!viewer.user) return null;
  const now = drawnAt();
  const [data, card] = await Promise.all([homeData(viewer.user.id, now), foundingOf(viewer.user.id)]);
  // The confirmation shows for 3 days after the card was used, until Continue is pressed.
  const founding = card.founding && card.redeemedAt !== null && now - card.redeemedAt.getTime() < 3 * 24 * 60 * 60 * 1000;
  return <HomePage founding={founding} name={data.name} live={data.live} upcoming={data.upcoming} checklist={data.checklist} links={LINKS} now={now} />;
}

/** Home (SPEC, Home Screen; Jed, Dec 2). */
export default function Home() {
  return (
    <main className="mx-auto w-full max-w-[1040px] flex-1 px-gutter pt-block pb-block">
      <Suspense fallback={<h1 className="sr-only">Home</h1>}>
        <HomeForViewer />
      </Suspense>
    </main>
  );
}
