"use client";

import { useRef, useState, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ds/Button";
import { SelectField, TextAreaField, TextField } from "@/components/ds/Field";
import { Band, Box } from "@/components/ds/Surface";
import { Tag } from "@/components/ds/Tag";
import { OFFERED_SPORTS, sportLabel, type Sport } from "@/lib/rosters/types";
import { ACCEPT, FILE_KINDS, KIND_LABELS, nameOf, readLabel, sizeLabel, typeTag, type FileKind, type FileProblem, type QueuedFile } from "@/lib/upload/files";
import { MAX_FILE_BYTES, MAX_FILES } from "@/lib/upload/limits";

/** "Files are read, then deleted. We never store them." Said on every step that touches a file. */
export const FILES_PROMISE = "Files are read, then deleted. We never store them.";

/** One problem, above the file list, with what to do about it (design: T-Upload-Err-*). */
function ProblemAlert({ problem, onAction }: { problem: FileProblem; onAction: () => void }) {
  return (
    <div role="alert" className="grid grid-cols-[auto_1fr_auto] items-start gap-3 border-2 border-sb-stamp bg-sb-stamp-fill px-3.5 py-3">
      <span aria-hidden="true" className="grid h-6 w-6 place-items-center bg-sb-stamp font-sb-mono text-sm font-bold text-white">
        !
      </span>
      <div>
        <div className="text-base font-bold">{problem.head}</div>
        <div className="mt-0.5 text-[15px] leading-[1.45]">{problem.body}</div>
      </div>
      <Button onClick={onAction}>{problem.action === "remove" ? "Remove file" : "Replace file"}</Button>
    </div>
  );
}

/** The kind picker on each file: guessed from its name, changed here (Jed, Dec 1). */
function KindSelect({ id, value, onChange, label }: { id: string; value: FileKind; onChange: (kind: FileKind) => void; label: string }) {
  return (
    <select
      id={id}
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value as FileKind)}
      className="h-11 border-[1.5px] border-sb-ink bg-white px-2 font-sb-sans text-[15px] text-sb-ink"
    >
      {FILE_KINDS.map((kind) => (
        <option key={kind} value={kind}>
          {KIND_LABELS[kind]}
        </option>
      ))}
    </select>
  );
}

export interface DropStepProps {
  school: string;
  sport: Sport | "";
  onSchool: (school: string) => void;
  onSport: (sport: Sport) => void;
  schoolError: boolean;
  sportError: boolean;
  queue: readonly QueuedFile[];
  /** `replacing`: the file a "Replace file" pick takes the place of. */
  onAdd: (files: File[], replacing?: string) => void;
  onRemove: (id: string) => void;
  onKind: (id: string, kind: FileKind) => void;
  paste: string;
  onPaste: (text: string) => void;
  pasteKind: FileKind;
  onPasteKind: (kind: FileKind) => void;
  problems: readonly FileProblem[];
  /** A line about the queue itself: "Only 10 files at a time. 2 were left out." */
  note: string | null;
  onRead: () => void;
  cancelHref: string;
  /** The upload consent, until the account has given it. */
  consent: ReactNode;
  /** Whether Read can go: false until the consent is given. */
  canRead: boolean;
}

/** Step 1 (design: T-Upload-Drop): the school, the sport, the files and an optional paste. */
export function DropStep(props: DropStepProps) {
  const picker = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const replaceFor = useRef<string | null>(null);
  const count = props.queue.length + (props.paste.trim() ? 1 : 0);

  const act = (problem: FileProblem) => {
    if (problem.action === "remove") {
      props.onRemove(problem.fileId);
      return;
    }
    // Replace: pick a file, which takes the old one's place.
    replaceFor.current = problem.fileId;
    picker.current?.click();
  };

  const take = (files: File[]) => {
    if (files.length === 0) return;
    const replacing = replaceFor.current ?? undefined;
    replaceFor.current = null;
    props.onAdd(files, replacing);
  };

  return (
    <div className="flex min-w-0 flex-[1.5_1_520px] flex-col gap-4">
      <div className="flex flex-wrap gap-3.5">
        <div className="flex-[2_1_260px]">
          <TextField
            id="up-school"
            label="School"
            value={props.school}
            autoComplete="off"
            onChange={(event) => props.onSchool(event.target.value)}
            error={props.schoolError ? "Add the school's name." : undefined}
          />
        </div>
        <div className="flex-[1_1_160px]">
          <SelectField
            id="up-sport"
            label="Sport"
            value={props.sport}
            onChange={(event) => props.onSport(event.target.value as Sport)}
            error={props.sportError ? "Pick a sport." : undefined}
          >
            {props.sport === "" && <option value="">Pick a sport</option>}
            {OFFERED_SPORTS.map((sport) => (
              <option key={sport} value={sport}>
                {sportLabel(sport)}
              </option>
            ))}
          </SelectField>
        </div>
      </div>

      <div>
        {/* The real file input is hidden; the ring goes round the drop zone when it has focus. */}
        <div className="sb-ring-within">
          <label
            htmlFor="up-file"
            onDragOver={(event) => {
              event.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(event) => {
              event.preventDefault();
              setOver(false);
              take([...event.dataTransfer.files]);
            }}
            className={`box-border flex min-h-[190px] cursor-pointer flex-col items-center justify-center gap-2.5 border-2 border-sb-ink p-5 text-center ${over ? "border-solid bg-sb-highlighter/25" : "border-dashed bg-white"}`}
          >
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" aria-hidden="true">
              <path d="M12 16V4M7 9l5-5 5 5M4 15v5h16v-5" />
            </svg>
            <span className="font-sb-cond text-[21px] leading-[1.2] font-bold">Drop a roster, stats or schedule: PDF, photo, spreadsheet or pasted text.</span>
            <span className="text-[15px] text-sb-ink-2">
              Several files at once is fine. <span className="font-semibold underline">Choose files</span>
            </span>
            <span className="font-sb-mono text-xs font-medium text-sb-ink-3">
              PDF · JPG · PNG · HEIC · XLSX · CSV · UP TO {MAX_FILE_BYTES / (1024 * 1024)} MB EACH · {MAX_FILES} FILES MAX
            </span>
          </label>
          <input
            ref={picker}
            id="up-file"
            type="file"
            multiple
            accept={ACCEPT}
            className="sr-only"
            onChange={(event) => {
              take([...(event.target.files ?? [])]);
              event.target.value = "";
            }}
          />
        </div>
        <p className="mt-2 mb-0 text-sm font-semibold">{FILES_PROMISE}</p>
      </div>

      {props.problems.map((problem) => (
        <ProblemAlert key={problem.fileId} problem={problem} onAction={() => act(problem)} />
      ))}
      {props.note && (
        <p role="status" className="m-0 text-sm font-semibold text-sb-stamp">
          {props.note}
        </p>
      )}

      {props.queue.length > 0 && (
        <Box>
          <Band>
            <span>READY TO READ</span>
            <span className="font-sb-mono text-xs font-medium tracking-normal">
              {props.queue.length} {props.queue.length === 1 ? "FILE" : "FILES"}
            </span>
          </Band>
          <div className="relative overflow-x-auto">
            <table className="w-full border-collapse text-[15px]">
              <caption className="sr-only">Files ready to read</caption>
              <thead className="sr-only">
                <tr>
                  <th scope="col">Type</th>
                  <th scope="col">File</th>
                  <th scope="col">Size</th>
                  <th scope="col">What it is</th>
                  <th scope="col">Remove</th>
                </tr>
              </thead>
              <tbody>
                {props.queue.map((item) => {
                  const name = nameOf(item);
                  return (
                    <tr key={item.id} className="border-b border-sb-rule last:border-b-0">
                      <td className="w-9 px-2.5 py-1">
                        <Tag tone="ink">{typeTag(name)}</Tag>
                      </td>
                      <th scope="row" className="px-2.5 text-left font-semibold break-all">
                        {name}
                      </th>
                      <td className="px-2.5 font-sb-mono whitespace-nowrap text-sb-ink-3">
                        {item.source.type === "file" ? sizeLabel(item.source.file.size) : ""}
                      </td>
                      <td className="px-2.5 py-1">
                        <KindSelect id={`kind-${item.id}`} value={item.kind} onChange={(kind) => props.onKind(item.id, kind)} label={`What ${name} is`} />
                      </td>
                      <td className="px-2.5 text-right">
                        <Button variant="text" onClick={() => props.onRemove(item.id)} aria-label={`Remove ${name}`}>
                          Remove
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Box>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <TextAreaField
            id="up-paste"
            label="Or paste a table"
            rows={3}
            value={props.paste}
            onChange={(event) => props.onPaste(event.target.value)}
            placeholder="Copy rows from a website, email or spreadsheet and paste them here."
          />
        </div>
        {props.paste.trim() && <KindSelect id="kind-paste" value={props.pasteKind} onChange={props.onPasteKind} label="What the pasted table is" />}
      </div>

      {props.consent}
      <div className="flex flex-wrap items-center gap-4 pt-1">
        <Button variant="primary" className="min-h-12 text-base" onClick={props.onRead} disabled={!props.canRead}>
          {readLabel(count)}
        </Button>
        <ButtonLink variant="text" href={props.cancelHref}>
          Cancel
        </ButtonLink>
      </div>
    </div>
  );
}

/** The column beside the drop zone (full page only): what is read, and how to take a photo that reads. */
export function DropAside() {
  return (
    <aside className="flex min-w-0 flex-[1_1_340px] flex-col gap-4" aria-label="What we read">
      <section className="border-2 border-sb-ink bg-white">
        <Band>
          <span>WHAT WE PULL OUT</span>
        </Band>
        <table className="w-full border-collapse text-[15px]">
          <tbody>
            {[
              ["Roster", "Number, name, position, grade, height, weight"],
              ["Stats", "Season totals for each player"],
              ["Schedule", "Dates, opponents, results"],
            ].map(([what, detail]) => (
              <tr key={what} className="border-b border-sb-rule last:border-b-0">
                <th scope="row" className="h-11 w-[110px] px-2.5 text-left font-semibold">
                  {what}
                </th>
                <td className="px-2.5">{detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="border-2 border-sb-ink bg-white px-4 py-3.5">
        <h2 className="m-0 font-sb-mono text-xs font-semibold">PHOTOS READ BEST WHEN</h2>
        <ul className="mt-2 mb-0 pl-[18px] text-[15px] leading-[1.6]">
          <li>the page is flat and fills the frame</li>
          <li>the light is even, no glare</li>
          <li>one page per photo</li>
        </ul>
      </section>
      <p className="m-0 text-sm text-sb-ink-3">
        Pronunciations aren&apos;t in most rosters. You&apos;ll add them on the next screen, once, and they&apos;re saved for every game.
      </p>
    </aside>
  );
}
