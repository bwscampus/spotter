"use client";

import { useState } from "react";
import { Button } from "@/components/ds/Button";
import { Band } from "@/components/ds/Surface";
import { Tag } from "@/components/ds/Tag";
import { checksHeading, type Check, type CheckOption } from "@/lib/upload/checks";

/**
 * "Things to check" (design: T-Upload-Review): each check with its tag, what
 * it's about, and Fix, which opens its answers. Once one is picked the check
 * says so with a tick. Saving with checks still open is allowed.
 */
export function ChecksPanel({ checks, onAnswer }: { checks: readonly Check[]; onAnswer: (check: Check, option: CheckOption) => void }) {
  const [fixing, setFixing] = useState<string | null>(null);
  return (
    <aside aria-label="Things to check" className="flex min-h-0 min-w-0 flex-[0_0_380px] flex-col overflow-auto max-[1100px]:flex-auto">
      <div className="border-2 border-sb-ink bg-white">
        <Band>
          <span role="status">{checksHeading(checks)}</span>
        </Band>
        {checks.length === 0 && <p className="m-0 border-b border-sb-rule px-3.5 py-3 text-[15px]">Nothing to check. The table is ready to save.</p>}
        {checks.map((check) => {
          const open = fixing === check.id && check.done === null;
          return (
            <div key={check.id} className={`border-b border-sb-rule px-3.5 py-3 ${check.done ? "bg-sb-ok/5" : "bg-white"}`}>
              <div className="flex items-start gap-2.5">
                <Tag tone={check.done ? "ok" : "warn"}>{check.tag}</Tag>
                <span className="flex-1" />
                {check.done === null && !open && (
                  <Button onClick={() => setFixing(check.id)} aria-label={`Fix: ${check.head}`}>
                    Fix
                  </Button>
                )}
              </div>
              <p className="mt-2 mb-0 text-[15px] leading-[1.4] font-semibold">{check.head}</p>
              <p className="mt-0.5 mb-0 text-sm leading-[1.45] text-sb-ink-2">{check.body}</p>
              {open && (
                <div className="mt-2.5 flex flex-col gap-2">
                  {check.options.map((option) => (
                    <Button
                      key={option.label}
                      className="justify-start"
                      onClick={() => {
                        setFixing(null);
                        onAnswer(check, option);
                      }}
                    >
                      {option.label}
                    </Button>
                  ))}
                </div>
              )}
              {check.done && <p className="mt-2 mb-0 font-sb-mono text-[13px] font-semibold text-sb-ok">✓ {check.done}</p>}
            </div>
          );
        })}
        <p className="m-0 px-3.5 py-2.5 text-[13px] leading-normal text-sb-ink-3">&quot;0&quot; and &quot;00&quot; are kept as different numbers.</p>
      </div>
    </aside>
  );
}
