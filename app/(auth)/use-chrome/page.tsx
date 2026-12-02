import type { Metadata } from "next";
import { UseChromeOrEdge } from "@/components/auth/UseChromeOrEdge";
import { TouchHint } from "@/components/shell/TouchHint";

export const metadata: Metadata = { title: "Use Chrome or Edge" };

/**
 * Firefox and other laptop browsers see this in place of sign-in and the app
 * (proxy.ts rewrites to it, keeping their address). An iPad asking for the
 * desktop site lands here as a "Mac": TouchHint tells the server and reloads.
 */
export default function UseChromePage() {
  return (
    <main className="flex flex-1 items-center justify-center px-gutter py-section">
      <TouchHint reload />
      <UseChromeOrEdge />
    </main>
  );
}
