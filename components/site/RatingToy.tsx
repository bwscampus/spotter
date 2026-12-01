"use client";

import { useState } from "react";

/** The 1 to 5 rating in the How it works picture of a recap. It is a picture you can press: nothing is saved. */
export function RatingToy() {
  const [rating, setRating] = useState(4);
  return (
    <div role="group" aria-label="A sample rating. Nothing is saved." className="mt-1.5 flex gap-1.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          aria-pressed={rating === n}
          onClick={() => setRating(n)}
          className={`h-11 w-11 cursor-pointer border border-sb-ink font-sb-mono text-base font-bold ${rating === n ? "bg-sb-ink text-white" : "bg-white text-sb-ink"}`}
        >
          {n}
        </button>
      ))}
    </div>
  );
}
