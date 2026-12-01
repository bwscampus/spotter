import { Button } from "@/components/ds/Button";
import { Band } from "@/components/ds/Surface";
import { FILES_PROMISE } from "./DropStep";

/** The three things reading does (design: T-Upload-Reading). */
export interface ReadingPhase {
  name: string;
  detail: string;
  state: "done" | "now" | "next";
}

const STATE_TEXT = { done: "DONE", now: "WORKING", next: "NEXT" } as const;

/** TUNING: about how long a file takes to read, for "ABOUT 20 SECONDS". */
export const SECONDS_PER_FILE = 7;

/**
 * Step 2: one card while the files are read, one after another. The bar moves
 * by files done, in steps: nothing on it animates, so it is the same with
 * reduced motion.
 */
export function ReadingStep({ total, done, phases, onCancel }: { total: number; done: number; phases: readonly ReadingPhase[]; onCancel: () => void }) {
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  const seconds = Math.max(10, Math.round((total * SECONDS_PER_FILE) / 10) * 10);
  return (
    <div className="flex flex-1 items-start justify-center px-[clamp(16px,2.4vw,32px)] py-12">
      <section aria-busy="true" aria-labelledby="reading-head" className="w-full max-w-[640px] border-2 border-sb-ink bg-white shadow-sb-hard">
        <Band>
          <span id="reading-head">
            READING {total} {total === 1 ? "FILE" : "FILES"}
          </span>
          <span className="font-sb-mono text-xs font-medium tracking-normal">ABOUT {seconds} SECONDS</span>
        </Band>
        <ol className="m-0 list-none px-0 py-2">
          {phases.map((phase, index) => (
            <li key={phase.name} className="grid grid-cols-[36px_1fr_auto] items-center gap-3 px-[18px] py-3">
              <span
                aria-hidden="true"
                className={`grid h-[26px] w-[26px] place-items-center border-2 border-sb-ink font-sb-mono text-[13px] font-bold ${
                  phase.state === "done" ? "bg-sb-ink text-white" : phase.state === "now" ? "bg-sb-highlighter" : "bg-white"
                }`}
              >
                {phase.state === "done" ? "✓" : index + 1}
              </span>
              <span>
                <span className={`block font-sb-cond text-lg font-bold ${phase.state === "next" ? "text-sb-ink-3" : ""}`}>{phase.name}</span>
                <span className="block text-sm text-sb-ink-3">{phase.detail}</span>
              </span>
              <span className={`font-sb-mono text-xs font-semibold ${phase.state === "next" ? "text-sb-ink-3" : ""}`}>{STATE_TEXT[phase.state]}</span>
            </li>
          ))}
        </ol>
        <div className="px-[18px] pb-4">
          <div
            role="progressbar"
            aria-label="Reading progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="h-2.5 border border-sb-ink bg-sb-paper"
          >
            <div className="h-full bg-sb-ink" style={{ width: `${percent}%` }} />
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-sb-ink px-[18px] py-3">
          <span className="text-sm text-sb-ink-3">{FILES_PROMISE}</span>
          <Button onClick={onCancel}>Cancel</Button>
        </div>
      </section>
    </div>
  );
}
