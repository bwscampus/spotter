/**
 * A stadium: its bowl, the stands' tier and two light towers, drawn like a Lucide
 * icon (24 grid, 2px round strokes), which has no stadium of its own. Marks a
 * neutral site on Create Game (SPEC, Create Game).
 */
export function StadiumMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M4 10V3M20 10V3M2.5 3h3M18.5 3h3" />
      <path d="M2 13c0-1.9 4.5-3.5 10-3.5s10 1.6 10 3.5v4c0 1.9-4.5 3.5-10 3.5S2 18.9 2 17Z" />
      <path d="M2 13c0 1.9 4.5 3.5 10 3.5s10-1.6 10-3.5" />
    </svg>
  );
}
