import Link from "next/link";
import { buttonClass } from "@/components/ds/Button";
import type { ChecklistItem } from "@/lib/home/home";

/**
 * "Get ready for your first game." (design: A-Home, new user): six steps,
 * each done or not from the account's own data. Only the next one has a
 * button; the ones after it say what they wait for.
 */
export function Checklist({ name, items }: { name: string | null; items: readonly ChecklistItem[] }) {
  const done = items.filter((item) => item.state === "done").length;
  return (
    <section aria-labelledby="home-checklist" className="min-w-0 flex-[1.6_1_min(560px,100%)]">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <div className="font-sb-mono text-[13px] font-semibold text-sb-stamp">{name ? `WELCOME, ${name.toUpperCase()}` : "WELCOME"}</div>
          <h1 id="home-checklist" className="mt-1.5 mb-0 font-sb-cond text-[40px] leading-none font-bold">
            Get ready for your first game.
          </h1>
        </div>
        <div className="text-right">
          <div className="font-sb-cond text-[28px] leading-none font-bold">
            {done} of {items.length}
          </div>
          {/* A picture of the same count: the words above say it. */}
          <div aria-hidden="true" className="mt-1.5 h-2 w-[180px] border border-sb-ink bg-sb-rule-2">
            <div className="h-full bg-sb-ink" style={{ width: `${Math.round((done / items.length) * 100)}%` }} />
          </div>
        </div>
      </div>
      <ol className="mt-5 mb-0 list-none border-2 border-sb-ink bg-white p-0">
        {items.map((item, index) => (
          <li
            key={item.id}
            className={`grid grid-cols-[44px_1fr_auto] items-center gap-3.5 border-b border-sb-rule px-4 py-3.5 last:border-b-0 ${item.state === "next" ? "bg-sb-warn-fill" : "bg-white"}`}
          >
            <span
              aria-hidden="true"
              className={`box-border grid h-[30px] w-[30px] place-items-center border-2 border-sb-ink font-sb-mono text-[15px] font-bold ${
                item.state === "done" ? "bg-sb-ink text-white" : item.state === "next" ? "bg-sb-highlighter text-sb-ink" : "bg-white text-sb-ink"
              }`}
            >
              {item.state === "done" ? "✓" : index + 1}
            </span>
            <span className="min-w-0">
              <span className={`block font-sb-cond text-[19px] leading-[1.2] font-bold ${item.state === "done" ? "text-sb-ink-3" : "text-sb-ink"}`}>
                {item.title}
                <span className="sr-only">{item.state === "done" ? " (done)" : item.state === "next" ? " (next)" : ""}</span>
              </span>
              <span className="mt-0.5 block text-[15px] leading-[1.45] text-sb-ink-2">{item.detail}</span>
            </span>
            {item.state === "next" && item.action.href ? (
              <Link href={item.action.href} className={buttonClass("primary", "px-[18px]")}>
                {item.action.label}
              </Link>
            ) : (
              <span className="font-sb-mono text-[13px] font-medium text-sb-ink-3">{item.action.label}</span>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
