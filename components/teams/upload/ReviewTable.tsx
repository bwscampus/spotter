"use client";

import { useState } from "react";
import type { EditorRow, PlayerField } from "@/lib/rosters/editor";
import { parsePronunciations, writePronunciations } from "@/lib/rosters/pronunciations";

const TH = "sticky top-0 z-[1] border-b-2 border-sb-ink bg-white px-2.5 py-2 text-left font-sb-mono text-xs font-semibold whitespace-nowrap";
const TD = "border-b border-sb-rule px-1 align-middle";
/** A cell that reads as text until it is hovered or focused (design: T-Upload, `.cell`). */
const CELL =
  "box-border h-11 w-full min-w-0 border border-transparent bg-transparent px-1.5 font-sb-sans text-[15px] text-sb-ink hover:border-sb-rule-3 hover:bg-white focus:bg-white";

/** The pronunciation box: typed freely (commas and all), kept as the list it means. */
function PronunciationCell({ row, label, onChange }: { row: EditorRow; label: string; onChange: (said: string[]) => void }) {
  const [text, setText] = useState(writePronunciations(row.player.pronunciations));
  return (
    <input
      aria-label={label}
      value={text}
      placeholder="Add pronunciation"
      onChange={(event) => {
        setText(event.target.value);
        onChange(parsePronunciations(event.target.value));
      }}
      className={`${CELL} font-semibold text-sb-stamp placeholder:font-normal placeholder:text-sb-ink-3`}
    />
  );
}

export interface ReviewTableProps {
  rows: readonly EditorRow[];
  /** Rows an open check is about: amber. */
  look: ReadonlySet<string>;
  onField: (key: string, field: PlayerField, value: string) => void;
  onPronunciations: (key: string, said: string[]) => void;
  onStarter: (key: string, starter: boolean) => void;
}

/**
 * The review table (design: T-Upload-Review). Every cell can be typed in.
 * A row a check is about is amber; one with no pronunciation is pale yellow.
 */
export function ReviewTable({ rows, look, onField, onPronunciations, onStarter }: ReviewTableProps) {
  return (
    <div className="relative min-h-0 flex-auto overflow-auto border-2 border-sb-ink bg-white" role="region" aria-label="Players" tabIndex={0}>
      <table className="w-full min-w-[860px] border-collapse text-[15px]">
        <caption className="sr-only">Players to save</caption>
        <thead>
          <tr>
            <th scope="col" className={`${TH} w-[64px]`}>
              #
            </th>
            <th scope="col" className={TH}>
              FIRST
            </th>
            <th scope="col" className={TH}>
              LAST
            </th>
            <th scope="col" className={`${TH} w-[26%]`}>
              PRONUNCIATION
            </th>
            <th scope="col" className={TH}>
              POS
            </th>
            <th scope="col" className={TH}>
              GRADE
            </th>
            <th scope="col" className={TH}>
              HT
            </th>
            <th scope="col" className={`${TH} text-center`}>
              STARTER
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const who = [row.player.first_name, row.player.last_name].filter(Boolean).join(" ") || "new player";
            const bg = look.has(row.key) ? "bg-sb-warn-fill" : row.player.pronunciations.length === 0 ? "bg-sb-highlighter/20" : "bg-white";
            const field = (name: PlayerField, label: string, extra = "") => (
              <input
                aria-label={`${label} for ${who}`}
                value={row.player[name] ?? ""}
                onChange={(event) => onField(row.key, name, event.target.value)}
                className={`${CELL} ${extra}`}
              />
            );
            return (
              <tr key={row.key} className={bg}>
                {/* "0" and "00" are kept as typed: the number is text. */}
                <td className={TD}>{field("jersey", "Number", "font-sb-mono font-bold")}</td>
                <td className={TD}>{field("first_name", "First name")}</td>
                <td className={`${TD} min-w-[11em]`}>{field("last_name", "Last name", "font-semibold")}</td>
                <td className={TD}>
                  <PronunciationCell row={row} label={`Pronunciation for ${who}`} onChange={(said) => onPronunciations(row.key, said)} />
                </td>
                <td className={TD}>{field("position", "Position")}</td>
                <td className={TD}>{field("grade", "Grade")}</td>
                <td className={TD}>{field("height", "Height", "font-sb-mono")}</td>
                <td className={`${TD} text-center`}>
                  <label className="inline-grid h-11 w-11 cursor-pointer place-items-center">
                    <input
                      type="checkbox"
                      checked={row.player.starter === true}
                      onChange={(event) => onStarter(row.key, event.target.checked)}
                      aria-label={`Starter: ${who}`}
                      className="h-5 w-5 accent-sb-ink"
                    />
                  </label>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
