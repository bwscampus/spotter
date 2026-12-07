import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { MyBoard } from "@/components/myBoard/MyBoard";
import { getViewer } from "@/lib/server/auth";
import { getTemplate } from "@/lib/server/repo/templates";
import { HOME_PATH, safeNext } from "@/lib/nav";
import { keepBoard } from "./actions";

export const metadata: Metadata = { title: "Your board" };

async function MyBoardForViewer({ searchParams }: { searchParams: PageProps<"/my-board">["searchParams"] }) {
  await connection();
  const viewer = await getViewer();
  // proxy.ts sends a signed-out visitor to sign-in first, so this is only a backstop.
  if (!viewer.user) return null;
  const [saved, params] = await Promise.all([getTemplate(viewer.user.id), searchParams]);
  const back = typeof params.back === "string" ? safeNext(params.back) : HOME_PATH;
  return <MyBoard saved={saved} back={back === HOME_PATH ? null : back} keep={keepBoard} />;
}

/** Upload your own board (SPEC, Upload your own template; Jed, Dec 6: one each, free, team colors always). */
export default function MyBoardPage({ searchParams }: PageProps<"/my-board">) {
  return (
    <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-block pb-block">
      <Suspense fallback={<h1 className="text-hero font-light">Upload your old board</h1>}>
        <MyBoardForViewer searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
