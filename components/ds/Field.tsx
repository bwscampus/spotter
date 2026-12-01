import type { InputHTMLAttributes, ReactNode, Ref, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

// =============================================================================
// Form fields in the new look: a real <label>, the control, then a hint or an
// error under it. The control is tied to its hint and error for screen readers.
//
// When to check a field is the form's job: when the person leaves it or
// submits, never on every keystroke (docs/DESIGN_HANDOFF.md, X-System).
// An error is red text AND a red border, never colour alone, and says what to do.
// =============================================================================

/** What every field needs. `id` is required, so the label always points at its control. */
interface FieldText {
  id: string;
  label: string;
  /** Quiet help under the field. */
  hint?: string;
  /** What is wrong and what to do about it. The hint stays when an error shows. */
  error?: string;
}

const CONTROL =
  "block w-full border-2 bg-white px-2.5 font-sb-sans text-base text-sb-ink " +
  "disabled:border-sb-rule-3 disabled:bg-sb-rule-2 disabled:text-sb-ink-2";

function controlClass(error: string | undefined, extra: string): string {
  return `${CONTROL} ${error ? "border-sb-stamp" : "border-sb-ink"} ${extra}`.trim();
}

/**
 * The ids of the hint and error that are really on the page, for aria-describedby,
 * after any id the caller passed itself (a word counter beside the field, say).
 */
function describedBy(id: string, hint?: string, error?: string, own?: string): string | undefined {
  const ids = [own ?? "", hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean);
  return ids.length > 0 ? ids.join(" ") : undefined;
}

/** The label above and the hint and error below, around whichever control is passed in. */
function FieldFrame({ id, label, hint, error, children }: FieldText & { children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 mb-0 text-sm text-sb-ink-3">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 mb-0 text-sm font-semibold text-sb-stamp">
          {error}
        </p>
      )}
    </div>
  );
}

export function TextField({
  id,
  label,
  hint,
  error,
  className = "",
  "aria-describedby": ownDescribedBy,
  ref,
  ...props
}: FieldText & InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> }) {
  return (
    <FieldFrame id={id} label={label} hint={hint} error={error}>
      <input
        id={id}
        ref={ref}
        className={controlClass(error, `h-11 ${className}`)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error, ownDescribedBy)}
        {...props}
      />
    </FieldFrame>
  );
}

export function SelectField({
  id,
  label,
  hint,
  error,
  className = "",
  "aria-describedby": ownDescribedBy,
  children,
  ...props
}: FieldText & SelectHTMLAttributes<HTMLSelectElement> & { children: ReactNode }) {
  return (
    <FieldFrame id={id} label={label} hint={hint} error={error}>
      <select
        id={id}
        className={controlClass(error, `h-11 ${className}`)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error, ownDescribedBy)}
        {...props}
      >
        {children}
      </select>
    </FieldFrame>
  );
}

export function TextAreaField({
  id,
  label,
  hint,
  error,
  className = "",
  "aria-describedby": ownDescribedBy,
  rows = 4,
  ...props
}: FieldText & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <FieldFrame id={id} label={label} hint={hint} error={error}>
      <textarea
        id={id}
        rows={rows}
        className={controlClass(error, `py-2 ${className}`)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error, ownDescribedBy)}
        {...props}
      />
    </FieldFrame>
  );
}
