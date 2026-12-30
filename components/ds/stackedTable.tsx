import Link from "next/link";

// A list's table with less room than a laptop's full window (a phone, a laptop
// zoomed in, Chrome on half the screen): each row stacks, its name and Delete on
// the first line and the rest under them, each with its own label because the
// column headings no longer line up. The headings stay, on lines of their own, to
// sort by. At full width these classes do nothing.

export const stacked = {
  table: "max-lg:block",
  head: "max-lg:block",
  headRow: "max-lg:flex max-lg:flex-wrap max-lg:gap-x-6",
  /** A heading with nothing to sort by, and Delete's: said in the row instead. */
  headGone: "max-lg:hidden",
  body: "max-lg:block",
  row: "max-lg:relative max-lg:flex max-lg:flex-wrap max-lg:items-center max-lg:gap-x-6",
  /** Every cell of a row that opens something: see RowLinkFill. */
  cell: "lg:relative",
  /** The first line, beside Delete. */
  first: "max-lg:w-[calc(100%-4.5rem)] max-lg:pr-0",
  remove: "max-lg:order-1 max-lg:w-12",
  /** Everything else, after Delete. */
  rest: "max-lg:order-2",
  /** Something that takes a line to itself. */
  line: "max-lg:order-2 max-lg:w-full max-lg:pr-0",
};

/** A cell's own label, only while the row is stacked. */
export function StackedLabel({ children }: { children: string }) {
  return <span className="mr-1.5 text-slate lg:hidden">{children}</span>;
}

/**
 * The row's own link, under another of its cells, so a click anywhere on the row
 * opens it. The link in the name can only stretch over its own cell: Safari
 * ignores `position: relative` on a table row, and there it covered the whole
 * page. Hidden from the keyboard and screen readers, which have the name's link.
 * While the row is stacked it isn't a table row, and the name's link covers it.
 */
export function RowLinkFill({ href }: { href: string }) {
  return <Link href={href} prefetch={false} aria-hidden="true" tabIndex={-1} className="absolute inset-0 max-lg:hidden" />;
}
