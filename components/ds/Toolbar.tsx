import type { ReactNode } from "react";

// =============================================================================
// The toolbar under the header on every signed-in page: where you are on the
// left (a breadcrumb and the page title), what you can do on the right.
// =============================================================================

export function PageToolbar({
  title,
  crumb,
  children,
}: {
  /** The page's one <h1>. */
  title: string;
  /** Small mono text before the title, such as "Teams / Football". Plain text or links. */
  crumb?: ReactNode;
  /** The page's actions, right aligned. */
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-16 flex-none flex-wrap items-center gap-x-3.5 gap-y-2 border-b-2 border-sb-ink bg-sb-paper-2 px-8 py-2">
      <div className="min-w-0">
        {crumb && <p className="m-0 font-sb-mono text-[13px] font-medium text-sb-ink-3">{crumb}</p>}
        <h1 className="m-0 font-sb-cond text-[28px] font-bold leading-none">{title}</h1>
      </div>
      <span className="flex-1" />
      {children && <div className="flex flex-wrap items-center gap-3">{children}</div>}
    </div>
  );
}
