import Link from "next/link";
import type { ReactNode } from "react";
import type { PracticeName } from "@/lib/board/types";

// =============================================================================
// Practice mode's left rail (design: GameBoard, practice): a short list of
// made-up names to read out loud. Each one ticks when its box opens, by voice
// or by tap. The ticks and the count are written by the board's writer
// (data-practice, data-practice-count), so saying a name updates them at once.
// =============================================================================

export type { PracticeName } from "@/lib/board/types";

export function PracticeRail({
  names,
  onTap,
  onReset,
  nextHref,
  nextLabel,
  tip,
}: {
  names: readonly PracticeName[];
  onTap: (key: string) => void;
  onReset: () => void;
  /** Where "done" leads, such as setting up a real game. */
  nextHref: string;
  nextLabel: string;
  /** A line under the names, such as the full-screen tip. */
  tip?: ReactNode;
}) {
  return (
    <aside aria-label="Practice" className="flex min-w-0 flex-col border-[.12em] border-sb-ink bg-sb-paper-2">
      <div className="bg-sb-stamp px-[.6em] py-[.3em] font-sb-cond text-[1em] font-bold tracking-[.06em] text-white">PRACTICE · READ THESE OUT LOUD</div>
      <p className="m-0 px-[.7em] pt-[.6em] pb-[.3em] leading-[1.4]">Say each name like you would on air. Watch his box open. No mic? Tap the name.</p>
      <ol className="m-0 flex list-none flex-col gap-[.3em] px-[.5em] py-[.2em]">
        {names.map((item) => (
          <li key={item.key}>
            <button
              type="button"
              data-practice={item.key}
              data-done="false"
              onClick={() => onTap(item.key)}
              className="group flex min-h-[2.6em] w-full cursor-pointer items-center gap-[.5em] border border-sb-ink bg-white px-[.5em] text-left font-sb-board text-[1.1em] font-semibold text-sb-board data-[done=true]:bg-sb-highlighter"
            >
              <span
                aria-hidden="true"
                className="box-border grid h-[1.1em] w-[1.1em] place-items-center border-2 border-sb-ink bg-white text-[1em] leading-none text-white group-data-[done=true]:bg-sb-ink"
              >
                ✓
              </span>
              {item.name}
            </button>
          </li>
        ))}
      </ol>
      {tip && <p className="m-0 px-[.7em] pt-[.5em] leading-[1.4] text-sb-ink-2">{tip}</p>}
      <div className="mt-auto border-t border-sb-ink p-[.7em]">
        <div data-practice-going="">
          <div role="status" className="font-sb-cond text-[1.3em] font-bold">
            <span data-practice-count="">0</span> of 3 opened
          </div>
        </div>
        <div data-practice-done="" hidden>
          <div role="status" className="font-sb-cond text-[1.6em] leading-[1.1] font-bold">
            That&apos;s it. Set up your real game.
          </div>
          <div className="mt-[.6em] flex flex-wrap gap-[.5em]">
            <Link href={nextHref} className="inline-flex min-h-[max(2.45em,var(--board-target,44px))] items-center bg-sb-stamp px-[.8em] font-semibold text-white no-underline">
              {nextLabel}
            </Link>
            <button type="button" onClick={onReset} className="min-h-[max(2.45em,var(--board-target,44px))] cursor-pointer border border-sb-ink bg-white px-[.6em] font-sb-board text-[1em] font-medium text-sb-board">
              Keep practicing
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
