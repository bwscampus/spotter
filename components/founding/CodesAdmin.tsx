"use client";

import { useState } from "react";
import { codeStats, type CodesRow } from "@/lib/codesAdmin";

// =============================================================================
// /admin/codes (Jed, Dec 7): three numbers, then one table. Venue and Date dropped
// are lines you type on; each saves when you leave it. Setting a Date dropped is
// what makes a card's code work: a code without one answers "We don't recognize
// that code", the same as a made-up one.
// =============================================================================

const line =
  "w-full border-0 border-b border-transparent bg-transparent py-1 text-body text-ink placeholder:text-slate hover:border-edge focus:border-azure focus:shadow-[0_1px_0_0_var(--sc-azure)] focus-visible:outline-none aria-invalid:border-danger";

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "");

function Cell({
  label,
  code,
  field,
  initial,
  type,
  placeholder,
  save,
}: {
  label: string;
  code: string;
  field: "venue" | "droppedOn";
  initial: string;
  type: "text" | "date";
  placeholder?: string;
  save: (code: string, field: "venue" | "droppedOn", value: string) => Promise<{ ok: boolean }>;
}) {
  const [value, setValue] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  async function commit() {
    if (value === saved) return;
    setState("saving");
    const result = await save(code, field, value).catch(() => ({ ok: false }));
    if (result.ok) {
      setSaved(value);
      setState("saved");
    } else {
      setState("failed");
    }
  }
  return (
    <>
      <input
        type={type}
        aria-label={`${label} for ${code}`}
        className={line}
        value={value}
        placeholder={placeholder}
        maxLength={type === "text" ? 200 : undefined}
        aria-invalid={state === "failed" || undefined}
        onChange={(e) => {
          setValue(e.target.value);
          setState("idle");
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
      <span role="status" className="sr-only">
        {state === "saved" ? "Saved" : state === "failed" ? "Not saved" : ""}
      </span>
      {state === "failed" ? <span className="block text-danger">Didn&rsquo;t save. Try again.</span> : null}
    </>
  );
}

export function CodesAdmin({
  rows,
  save,
}: {
  rows: CodesRow[];
  save: (code: string, field: "venue" | "droppedOn", value: string) => Promise<{ ok: boolean }>;
}) {
  const stats = codeStats(rows);
  return (
    <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-block pb-block">
      <h1 className="text-hero font-light">Card codes</h1>
      <dl className="mt-block flex flex-wrap gap-x-16 gap-y-4">
        {(
          [
            ["Cards dropped", String(stats.dropped)],
            ["Sign-ups", String(stats.signUps)],
            ["Sign-up rate", stats.rate === null ? "–" : `${stats.rate}%`],
          ] as const
        ).map(([label, value]) => (
          <div key={label}>
            <dt className="text-slate">{label}</dt>
            <dd className="text-display leading-none font-light tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="relative mt-block overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-left">
          <caption className="sr-only">Every card code, where it was left and who used it</caption>
          <thead>
            <tr className="border-b border-edge">
              {["Code", "Venue", "Date dropped", "Signed up", "Account"].map((heading) => (
                <th key={heading} scope="col" className="py-2 pr-4 font-normal text-slate">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.code} className="border-b border-rule">
                <th scope="row" className="py-2 pr-4 align-top font-medium tabular-nums">
                  {row.code}
                </th>
                <td className="py-2 pr-4 align-top">
                  <Cell label="Venue" code={row.code} field="venue" initial={row.venue ?? ""} type="text" placeholder="Where it went" save={save} />
                </td>
                <td className="w-[11rem] py-2 pr-4 align-top">
                  <Cell label="Date dropped" code={row.code} field="droppedOn" initial={row.droppedOn ?? ""} type="date" save={save} />
                </td>
                <td className="py-2 pr-4 align-top whitespace-nowrap tabular-nums">{day(row.redeemedAt)}</td>
                <td className="py-2 align-top [overflow-wrap:anywhere]">{row.email ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
