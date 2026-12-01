import type { ReactNode } from "react";
import { Band } from "@/components/ds/Surface";

/** One titled block on the components page. `id` lets a test or a link jump straight to it. */
export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="mx-8 mt-8">
      <Band>
        <h2 id={`${id}-title`} className="m-0 text-sm font-bold">
          {title}
        </h2>
      </Band>
      <div className="border-2 border-t-0 border-sb-ink bg-sb-paper p-6">{children}</div>
    </section>
  );
}

/** The small grey caption over one example: "ERROR · REQUIRED". */
export function Caption({ children }: { children: ReactNode }) {
  return <p className="mt-0 mb-2 font-sb-mono text-xs font-semibold text-sb-ink-3">{children}</p>;
}
