import type { Ref } from "react";

// =============================================================================
// The red box at the top of a form that failed: every problem in one list,
// each one a link that jumps to its field. The form moves focus here after a
// failed submit, so a keyboard or screen reader user hears what went wrong
// straight away. The box only exists once there are errors, so focus it in an
// effect that runs after the errors are set, not in the submit handler itself.
// =============================================================================

export interface FieldError {
  /** The id of the field to jump to. */
  fieldId: string;
  /** What to do, as a short sentence: "Pick a home team." */
  message: string;
}

/** "Fix this to continue:" for one problem, "Fix 2 things to continue:" for more. */
export function errorSummaryHeading(count: number): string {
  return count === 1 ? "Fix this to continue:" : `Fix ${count} things to continue:`;
}

export function ErrorSummary({ errors, ref }: { errors: readonly FieldError[]; ref?: Ref<HTMLDivElement> }) {
  if (errors.length === 0) return null;
  return (
    <div ref={ref} role="alert" tabIndex={-1} className="border-2 border-sb-stamp bg-sb-stamp-fill px-3.5 py-3 text-[15px] leading-relaxed">
      <b>{errorSummaryHeading(errors.length)}</b>
      <ul className="mt-1 mb-0 list-disc pl-[18px]">
        {errors.map((error) => (
          <li key={error.fieldId}>
            <a href={`#${error.fieldId}`} className="text-sb-ink underline hover:text-sb-stamp">
              {error.message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
