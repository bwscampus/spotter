import type { ReactNode } from "react";
import { APP_NAME } from "@/lib/brand";

/**
 * A page with nothing to show, said plainly: the name, what happened, one
 * sentence, and the way on (Jed, Dec 30). It reads no session and no database,
 * so it still draws when those are what broke.
 */
export function DeadEnd({ title, line, children }: { title: string; line: string; children: ReactNode }) {
  return (
    <main className="flex min-h-screen flex-1 flex-col items-center justify-center bg-page px-gutter py-16 text-center text-ink">
      <p className="text-title font-medium tracking-[-0.01em]">{APP_NAME}</p>
      <h1 className="mt-block text-hero font-light text-balance">{title}</h1>
      <p className="mt-3 max-w-[32rem] text-lead text-slate">{line}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">{children}</div>
    </main>
  );
}
