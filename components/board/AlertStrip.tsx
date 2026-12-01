import type { AlertAction, BoardAlert } from "@/lib/board/alerts";

// =============================================================================
// The one alert strip under the board's top bar (design: X-Alerts). It sits in
// the layout, so it pushes the board down and never covers an open box. It
// never moves or fades. Which alert shows is decided by lib/board/alerts.ts.
// =============================================================================

export function AlertStrip({ alert, onAction, onHide }: { alert: BoardAlert | null; onAction: (action: AlertAction) => void; onHide: (alert: BoardAlert) => void }) {
  const amber = alert?.tone === "amber";
  return (
    // The region is always on the page, so a screen reader announces an alert when it appears.
    <div role="status" className="flex-none">
      {alert && (
        <div
          data-alert={alert.kind}
          className={`flex items-center gap-[.6em] border-b px-[.8em] py-[.35em] text-sb-ink ${amber ? "border-sb-warn bg-sb-warn-fill" : "border-sb-ink bg-sb-paper"}`}
        >
          <span
            aria-hidden="true"
            className={`grid h-[1.4em] w-[1.4em] flex-none place-items-center border-2 font-sb-mono text-[1em] leading-none font-bold ${amber ? "border-sb-warn text-sb-warn" : "border-sb-ink text-sb-ink"}`}
          >
            {alert.icon}
          </span>
          <span className="font-bold whitespace-nowrap">{alert.head}</span>
          <span className="min-w-0">{alert.body}</span>
          <span className="flex-1" />
          {alert.action && (
            <button
              type="button"
              onClick={() => alert.action && onAction(alert.action.does)}
              className="min-h-[max(2.45em,var(--board-target,44px))] cursor-pointer border border-sb-ink bg-white px-[.7em] font-sb-board text-[1em] font-semibold whitespace-nowrap text-sb-ink"
            >
              {alert.action.label}
            </button>
          )}
          {alert.canHide && (
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => onHide(alert)}
              className="h-[2.45em] w-[2.45em] cursor-pointer border-0 bg-transparent font-sb-sans text-[1.2em] font-bold text-sb-ink"
            >
              ×
            </button>
          )}
        </div>
      )}
    </div>
  );
}
