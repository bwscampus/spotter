"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/**
 * "On this page": the list of sections beside a legal page. It stays in view
 * on a wide screen and marks the section being read. On a narrow one it is a
 * plain box above the text.
 */
export function LegalContents({ items, other }: { items: ReadonlyArray<{ id: string; label: string }>; other: { href: string; label: string } }) {
  const [current, setCurrent] = useState(items[0]?.id ?? "");

  // The section whose heading most recently passed the top of the window is the one being read.
  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) setCurrent(entry.target.id);
      },
      { rootMargin: "-84px 0px -70% 0px" },
    );
    for (const item of items) {
      const section = document.getElementById(item.id);
      if (section) observer.observe(section);
    }
    return () => observer.disconnect();
  }, [items]);

  return (
    <nav
      aria-label="On this page"
      className="mt-6 box-border w-full min-w-0 flex-[0_1_260px] border-2 border-sb-ink bg-sb-paper px-1 pt-3 pb-2 min-[900px]:sticky min-[900px]:top-[84px] min-[900px]:z-[5] min-[900px]:border-0 min-[900px]:px-0 min-[900px]:pt-6"
    >
      <div className="px-2.5 pb-2 font-sb-mono text-xs font-semibold text-sb-ink-3">ON THIS PAGE</div>
      {items.map((item) => (
        <a
          key={item.id}
          href={`#${item.id}`}
          aria-current={item.id === current ? "true" : undefined}
          onClick={() => setCurrent(item.id)}
          className="flex min-h-11 items-center border-l-[3px] border-transparent px-2.5 text-[15px] font-medium text-sb-ink no-underline hover:bg-white aria-[current=true]:border-sb-stamp aria-[current=true]:bg-white aria-[current=true]:font-bold"
        >
          {item.label}
        </a>
      ))}
      <div className="mx-2.5 mt-3.5 border-t border-sb-ink pt-3">
        <Link href={other.href} className="inline-flex min-h-11 items-center text-[15px] font-medium text-sb-ink underline hover:text-sb-stamp">
          {other.label} →
        </Link>
      </div>
    </nav>
  );
}
