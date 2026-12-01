"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { readGameSnapshot } from "@/lib/game/snapshot";
import { liveHref } from "./LiveNamesGame";

/**
 * The old address of the live screen, /live. It goes to the game open in this
 * browser at its new address, or to Games when there isn't one. Kept so old
 * bookmarks and the screens not rebuilt yet still land in the right place.
 */
export function OpenGameRedirect() {
  const router = useRouter();
  useEffect(() => {
    const open = readGameSnapshot();
    router.replace(open ? liveHref(open.gameId) : "/games");
  }, [router]);
  return null;
}
