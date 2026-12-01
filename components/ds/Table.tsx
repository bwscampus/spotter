import type { HTMLAttributes, ReactNode, TdHTMLAttributes, ThHTMLAttributes } from "react";

// =============================================================================
// Tables in the new look: small mono headers that stay put while the rows
// scroll, 44px rows, and numbers right aligned in mono so they line up.
//
// Put the table in a box that scrolls (TableScroll) for the header to stick.
// =============================================================================

/**
 * A box that scrolls, so the table's header stays in view. Give it a `label`
 * when it has a fixed height: it then becomes a named region the keyboard can
 * reach and scroll with the arrow keys.
 */
export function TableScroll({ label, className = "", ...props }: HTMLAttributes<HTMLDivElement> & { label?: string }) {
  const region = label ? { role: "region", "aria-label": label, tabIndex: 0 } : {};
  return <div className={`overflow-auto border-2 border-sb-ink bg-white ${className}`.trim()} {...region} {...props} />;
}

export function Table({
  caption,
  children,
  className = "",
}: {
  /** What the table lists, for screen readers. It isn't drawn. */
  caption: string;
  children: ReactNode;
  className?: string;
}) {
  // border-separate keeps the header's bottom line when the header sticks.
  return (
    <table className={`w-full border-separate border-spacing-0 font-sb-sans text-[15px] ${className}`.trim()}>
      <caption className="sr-only">{caption}</caption>
      {children}
    </table>
  );
}

/** A column header. `numeric` right aligns it over a column of numbers. */
export function Th({ numeric = false, className = "", ...props }: ThHTMLAttributes<HTMLTableCellElement> & { numeric?: boolean }) {
  return (
    <th
      scope="col"
      className={`sticky top-0 whitespace-nowrap border-b-2 border-sb-ink bg-white px-2.5 py-2 font-sb-mono text-xs font-semibold ${numeric ? "text-right" : "text-left"} ${className}`.trim()}
      {...props}
    />
  );
}

/** A cell. `numeric` is for counts, stats and scores. */
export function Td({ numeric = false, className = "", ...props }: TdHTMLAttributes<HTMLTableCellElement> & { numeric?: boolean }) {
  return (
    <td className={`h-11 border-b border-sb-rule px-2.5 align-middle ${numeric ? "text-right font-sb-mono" : ""} ${className}`.trim()} {...props} />
  );
}
