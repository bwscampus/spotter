export const UPLOAD_STEPS = ["drop", "reading", "review", "saved"] as const;
export type UploadStep = (typeof UPLOAD_STEPS)[number];

const NAMES: Record<UploadStep, string> = {
  drop: "Drop",
  reading: "Reading",
  review: "Review",
  saved: "Saved",
};

/**
 * Drop → Reading → Review → Saved (design: T-Upload toolbar). A step done is
 * an ink box with a tick, the current one is highlighted, the rest are quiet.
 */
export function StepIndicator({ step }: { step: UploadStep }) {
  const at = UPLOAD_STEPS.indexOf(step);
  return (
    <ol aria-label="Upload progress" className="m-0 flex list-none flex-wrap gap-3.5 p-0">
      {UPLOAD_STEPS.map((each, index) => {
        const done = index < at;
        const current = index === at;
        return (
          <li
            key={each}
            aria-current={current ? "step" : undefined}
            className={`flex items-center gap-2 font-sb-mono text-[13px] font-semibold ${index <= at ? "text-sb-ink" : "text-sb-ink-3"}`}
          >
            <span
              aria-hidden="true"
              className={`grid h-[22px] w-[22px] place-items-center border-[1.5px] text-xs ${
                done ? "border-sb-ink bg-sb-ink text-white" : current ? "border-sb-ink bg-sb-highlighter text-sb-ink" : "border-sb-ink-3"
              }`}
            >
              {done ? "✓" : index + 1}
            </span>
            {NAMES[each]}
            {done && <span className="sr-only"> (done)</span>}
          </li>
        );
      })}
    </ol>
  );
}
