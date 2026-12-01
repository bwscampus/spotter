"use client";

// =============================================================================
// A segmented control: two to four choices side by side, one picked
// (Football / Basketball / Ice hockey, Sheet / Live).
//
// Underneath it is a group of real radio buttons, so the arrow keys, Tab and
// screen readers all work with no extra code. Each radio is hidden and its
// <label> is the part you see and click.
// =============================================================================

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

export function Segmented<T extends string>({
  label,
  name,
  options,
  value,
  onChange,
}: {
  /** What is being chosen, for screen readers: "Sport". It isn't drawn. */
  label: string;
  /** The radio group's name. Make it unique on the page. */
  name: string;
  options: ReadonlyArray<SegmentOption<T>>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="sr-only">{label}</legend>
      <div className="inline-flex border-[1.5px] border-sb-ink">
        {options.map((option) => (
          <label
            key={option.value}
            className="sb-ring-within flex min-h-11 cursor-pointer items-center border-r border-sb-ink bg-white px-3.5 text-sm font-semibold text-sb-ink last:border-r-0 has-checked:bg-sb-ink has-checked:text-white"
          >
            <input
              type="radio"
              className="sr-only"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
