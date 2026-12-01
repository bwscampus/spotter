"use client";

import Link from "next/link";
import { useRef, type KeyboardEvent, type ReactNode } from "react";

// =============================================================================
// Tabs with a red line under the current one. Two kinds:
//
//   TabLinks  each tab is a link to its own address (/teams/abc?tab=stats).
//             Use this when the tab should survive a reload or a shared link.
//   Tabs      each tab is a button that swaps a panel on the same page.
//             Left and Right move between tabs, as a tab list should.
// =============================================================================

const TAB =
  "inline-flex min-h-11 cursor-pointer items-center whitespace-nowrap border-0 border-b-4 border-solid bg-transparent px-3.5 font-sb-cond text-[15px] font-bold tracking-[.06em] text-sb-ink no-underline";

const lineFor = (current: boolean) => (current ? "border-b-sb-stamp" : "border-b-transparent");

export interface TabLink {
  href: string;
  label: string;
  current: boolean;
}

export function TabLinks({ label, tabs }: { /** What the tabs switch between, for screen readers. */ label: string; tabs: readonly TabLink[] }) {
  return (
    <nav aria-label={label} className="flex flex-wrap">
      {tabs.map((tab) => (
        <Link key={`${tab.href} ${tab.label}`} href={tab.href} aria-current={tab.current ? "page" : undefined} className={`${TAB} ${lineFor(tab.current)}`}>
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

export interface TabItem<T extends string> {
  id: T;
  label: string;
}

/** The id a tab button and its panel share, so each can point at the other. */
const tabId = (base: string, id: string) => `${base}-tab-${id}`;
const panelId = (base: string, id: string) => `${base}-panel-${id}`;

export function Tabs<T extends string>({
  label,
  idBase,
  tabs,
  value,
  onChange,
  tabClass = TAB,
}: {
  label: string;
  /** The live board passes its own em-sized class, so its tabs scale with the board. */
  tabClass?: string;
  /** A short unique word for this tab set, used to build the ids. */
  idBase: string;
  tabs: ReadonlyArray<TabItem<T>>;
  value: T;
  onChange: (id: T) => void;
}) {
  const list = useRef<HTMLDivElement>(null);

  /** Left, Right, Home and End pick a tab and move the focus to it. */
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    // If the value matches no tab (a bad ?tab= in the address), count from the first.
    const at = Math.max(0, tabs.findIndex((tab) => tab.id === value));
    const last = tabs.length - 1;
    const to =
      event.key === "ArrowRight" ? (at === last ? 0 : at + 1)
      : event.key === "ArrowLeft" ? (at === 0 ? last : at - 1)
      : event.key === "Home" ? 0
      : event.key === "End" ? last
      : -1;
    if (to < 0) return;
    event.preventDefault();
    onChange(tabs[to].id);
    list.current?.querySelector<HTMLElement>(`#${CSS.escape(tabId(idBase, tabs[to].id))}`)?.focus();
  }

  return (
    <div ref={list} role="tablist" aria-label={label} className="flex flex-wrap" onKeyDown={onKeyDown}>
      {tabs.map((tab) => {
        const current = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={tabId(idBase, tab.id)}
            aria-selected={current}
            aria-controls={panelId(idBase, tab.id)}
            // Only the current tab is in the Tab order; the arrows reach the rest.
            tabIndex={current ? 0 : -1}
            className={`${tabClass} ${lineFor(current)}`}
            onClick={() => onChange(tab.id)}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

/** The content for one tab. Render one per tab; only the current one shows. */
export function TabPanel({ idBase, id, current, children }: { idBase: string; id: string; current: boolean; children: ReactNode }) {
  return (
    <div role="tabpanel" id={panelId(idBase, id)} aria-labelledby={tabId(idBase, id)} hidden={!current} tabIndex={0}>
      {children}
    </div>
  );
}
