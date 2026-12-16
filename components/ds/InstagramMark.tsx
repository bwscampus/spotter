/**
 * Instagram's camera glyph: the text's own colour at rest, Instagram's colours while the link around it
 * (a `group`) is hovered or focused (Jed, Dec 14). Decorative: the link is labelled "Instagram".
 */
export function InstagramMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none" strokeWidth="2">
      <defs>
        <linearGradient id="instagram-colours" x1="2" y1="22" x2="22" y2="2" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FEDA75" />
          <stop offset="0.3" stopColor="#FA7E1E" />
          <stop offset="0.55" stopColor="#D62976" />
          <stop offset="0.8" stopColor="#962FBF" />
          <stop offset="1" stopColor="#4F5BD5" />
        </linearGradient>
      </defs>
      <g className="stroke-current group-hover:[stroke:url(#instagram-colours)] group-focus-visible:[stroke:url(#instagram-colours)]">
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4.2" />
        <path d="M17.3 6.7h.01" strokeLinecap="round" strokeWidth="2.6" />
      </g>
    </svg>
  );
}
