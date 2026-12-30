"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";

// Whichever tab is selected has an underline under it (SPEC, Home header).
const tab = "inline-flex min-h-12 items-center border-b-2 text-body transition-[color,border-color] duration-200";
const on = "border-azure text-ink";
const off = "border-transparent text-slate hover:text-ink";

/** Page navigation: links, the current one marked. */
export function NavTabs({ items, current, label }: { items: { label: string; href: string }[]; current: string; label: string }) {
  return (
    <nav aria-label={label}>
      {/* On a phone the four tabs share the row, so none runs off its edge. */}
      <ul className="flex gap-8 max-lg:gap-5 max-md:justify-between max-md:gap-2">
        {items.map((item) => (
          <li key={item.href}>
            <Link href={item.href} aria-current={item.label === current ? "page" : undefined} className={cn(tab, item.label === current ? on : off)}>
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * A choice within the page, like the analytics time period: a group of toggle
 * buttons drawn as underlined words. Not ARIA tabs: it filters a view, it
 * doesn't switch panels.
 */
export function LineTabs<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly T[];
  value: T;
  onChange: (next: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-x-6">
      {options.map((option) => (
        <button key={option} type="button" aria-pressed={option === value} onClick={() => onChange(option)} className={cn(tab, option === value ? on : off)}>
          {option}
        </button>
      ))}
    </div>
  );
}
