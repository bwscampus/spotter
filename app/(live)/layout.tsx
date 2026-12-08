import type { Metadata } from "next";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = { title: { template: `%s · ${APP_NAME}`, default: APP_NAME } };

// The live screen (Phase 5): the whole window is the board, so no header and
// no bottom bar ("Unless you are signed out or in a live game, the header is
// always there", Dec 1). Still under /games, so proxy.ts asks for sign-in first.
export default function LiveLayout({ children }: LayoutProps<"/">) {
  return children;
}
