import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { MyBoard } from "@/components/myBoard/MyBoard";
import { getViewer } from "@/lib/server/auth";
import { listBoards } from "@/lib/server/repo/templates";
import { HOME_PATH, safeNext } from "@/lib/nav";
import { keepBoard, openWith, remove, rename } from "./actions";

export const metadata: Metadata = { title: "Your boards" };

async function MyBoardForViewer({ searchParams }: { searchParams: PageProps<"/my-board">["searchParams"] }) {
  await connection();
  const viewer = await getViewer();
  // proxy.ts sends a signed-out visitor to sign-in first, so this is only a backstop.
  if (!viewer.user) return null;
  const [boards, params] = await Promise.all([listBoards(viewer.user.id), searchParams]);
  const back = typeof params.back === "string" ? safeNext(params.back) : HOME_PATH;
  // "Upload your own board" (Profile, the board picker) goes straight to the upload box (Jed, Dec 7: every button leads to what it says).
  const upload = params.upload === "1" || back !== HOME_PATH;
  return (
    <MyBoard
      key={upload ? "upload" : "list"}
      saved={boards}
      upload={upload}
      back={back === HOME_PATH ? null : back}
      actions={{ keep: keepBoard, openWith, rename, remove }}
    />
  );
}

/** Your boards (SPEC, Upload your own template; Jed, Dec 7: several, each with a name; team colors always). */
export default function MyBoardPage({ searchParams }: PageProps<"/my-board">) {
  return (
    <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-block pb-block">
      <Suspense fallback={null}>
        <MyBoardForViewer searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
