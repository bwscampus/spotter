"use client";

import { Search } from "lucide-react";
import { useId, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import { useAtLimit } from "./useAtLimit";

// Inputs and search are lines, not boxes (SPEC). The line turns deep azure and
// thickens on focus, which is the keyboard focus mark too.
const field =
  "w-full border-0 border-b border-edge bg-transparent py-3 text-body text-ink placeholder:text-slate focus:border-azure focus:shadow-[0_1px_0_0_var(--sc-azure)] focus-visible:outline-none aria-invalid:border-danger";

export function LineInput({
  label,
  hint,
  error,
  className,
  labelClassName,
  inputClassName,
  id,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  error?: string;
  /** For a line whose label is the thing itself, like a team's name over its score. */
  labelClassName?: string;
  inputClassName?: string;
}) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const noteId = `${inputId}-note`;
  const limit = useAtLimit(props.maxLength);
  const note = limit.note ?? hint;
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <label htmlFor={inputId} className={cn("text-slate", labelClassName)}>
        {label}
      </label>
      <input
        id={inputId}
        className={cn(field, inputClassName)}
        aria-invalid={error ? true : undefined}
        aria-describedby={note || error ? noteId : undefined}
        {...props}
        onInput={(event) => {
          limit.onInput(event);
          props.onInput?.(event);
        }}
      />
      {error ? (
        <p id={noteId} className="text-danger">
          {error}
        </p>
      ) : note ? (
        <p id={noteId} role={limit.note ? "status" : undefined} className="text-slate">
          {note}
        </p>
      ) : null}
    </div>
  );
}

export function SearchLine({ label, className, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <div className={cn("relative", className)}>
      <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-0 size-5 -translate-y-1/2 text-slate" />
      <input type="search" aria-label={label} className={cn(field, "pl-8")} {...props} />
    </div>
  );
}

/** A choice from a short list, drawn as a line like the inputs: the browser's own list opens on a click. */
export function LineSelect({
  label,
  options,
  className,
  id,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string; options: readonly { value: string; label: string }[] }) {
  const autoId = useId();
  const selectId = id ?? autoId;
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <label htmlFor={selectId} className="text-slate">
        {label}
      </label>
      <select id={selectId} className={cn(field, "cursor-pointer")} {...props}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/** A few lines of writing (Contact's message): the same line, taller, growing with what's typed. */
export function LineArea({
  label,
  hint,
  error,
  className,
  id,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; hint?: string; error?: string }) {
  const autoId = useId();
  const areaId = id ?? autoId;
  const noteId = `${areaId}-note`;
  const limit = useAtLimit(props.maxLength);
  const note = limit.note ?? hint;
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <label htmlFor={areaId} className="text-slate">
        {label}
      </label>
      <textarea
        id={areaId}
        className={cn(field, "field-sizing-content min-h-28 resize-none leading-normal")}
        aria-invalid={error ? true : undefined}
        aria-describedby={note || error ? noteId : undefined}
        {...props}
        onInput={(event) => {
          limit.onInput(event);
          props.onInput?.(event);
        }}
      />
      {error ? (
        <p id={noteId} className="text-danger">
          {error}
        </p>
      ) : note ? (
        <p id={noteId} role={limit.note ? "status" : undefined} className="text-slate">
          {note}
        </p>
      ) : null}
    </div>
  );
}
