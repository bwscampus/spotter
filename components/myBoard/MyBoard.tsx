"use client";

import { useState } from "react";
import { UploadRow } from "@/components/ds/Boxes";
import { Button } from "@/components/ds/Button";
import { LineInput } from "@/components/ds/LineInput";
import { Working } from "@/components/ds/Working";
import { BOARD_NAME_MAX, cleanTemplate, templateSummary, type BoardTemplate } from "@/lib/live/template";
import { sportLabel } from "@/lib/rosters/types";
import { BoardPicture, BoardsList, type MyBoardItem } from "./BoardsList";

// Your boards (SPEC, Upload your own template; Jed, Dec 7: several, each with a
// name; Dec 6: "StatCast should use team colors no matter what"). One file goes
// to /api/my-board/read, which answers the old board's layout; the preview
// draws it with the practice teams; Save board keeps it under its name. The
// approved mockup is /dev/styleguide/my-board.

export type BoardsAnswer = { ok: true; boards: MyBoardItem[] } | { ok: false; message: string };
export type BoardActions = {
  keep: (name: string, template: BoardTemplate) => Promise<BoardsAnswer>;
  openWith: (id: string) => Promise<BoardsAnswer>;
  rename: (id: string, name: string) => Promise<BoardsAnswer>;
  remove: (id: string) => Promise<BoardsAnswer>;
};

const READ_FAILED = "That didn't come through. Try again in a moment.";
const NOT_SAVED = "That didn't save. Check your connection and try again.";

/** Sends one file to be read: the board's layout, or why not in one line. */
export async function readBoard(file: File): Promise<{ ok: true; template: BoardTemplate } | { ok: false; message: string }> {
  const form = new FormData();
  form.append("file", file);
  let response: Response;
  try {
    response = await fetch("/api/my-board/read", { method: "POST", body: form });
  } catch {
    return { ok: false, message: READ_FAILED };
  }
  const body = (await response.json().catch(() => null)) as { template?: unknown; error?: string } | null;
  const template = response.ok ? cleanTemplate(body?.template) : null;
  return template ? { ok: true, template } : { ok: false, message: body?.error ?? READ_FAILED };
}

/** "Basketball board", or "Basketball board 2" when there's already one. */
export function suggestedName(sport: string, taken: readonly string[]): string {
  const base = `${sportLabel(sport) ?? "My"} board`;
  const used = new Set(taken.map((name) => name.toLowerCase()));
  for (let n = 1; ; n++) {
    const name = n === 1 ? base : `${base} ${n}`;
    if (!used.has(name.toLowerCase())) return name;
  }
}

type View = { kind: "list" } | { kind: "drop"; error?: string } | { kind: "reading" } | { kind: "preview"; template: BoardTemplate };

export function MyBoard({ saved, upload, back, actions }: { saved: MyBoardItem[]; upload: boolean; back: string | null; actions: BoardActions }) {
  const [boards, setBoards] = useState(saved);
  const [view, setView] = useState<View>({ kind: upload || saved.length === 0 ? "drop" : "list" });
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const read = async (files: File[]) => {
    if (files.length !== 1) {
      setView({ kind: "drop", error: "Upload one board at a time." });
      return;
    }
    setView({ kind: "reading" });
    const answer = await readBoard(files[0]);
    if (!answer.ok) {
      setView({ kind: "drop", error: answer.message });
      return;
    }
    setName(
      suggestedName(
        answer.template.sport,
        boards.map((board) => board.name),
      ),
    );
    setError(null);
    setView({ kind: "preview", template: answer.template });
  };

  /** Runs one change; the boards are then what the server says they are. */
  const change = async (run: () => Promise<BoardsAnswer>): Promise<boolean> => {
    if (saving) return false;
    setSaving(true);
    setError(null);
    const answer = await run().catch(() => ({ ok: false as const, message: NOT_SAVED }));
    setSaving(false);
    if (!answer.ok) {
      setError(answer.message);
      return false;
    }
    setBoards(answer.boards);
    if (answer.boards.length === 0) setView({ kind: "drop" });
    return true;
  };

  if (view.kind === "list") {
    return (
      <BoardsList
        boards={boards}
        busy={saving}
        error={error}
        back={back}
        onUpload={() => {
          setError(null);
          setView({ kind: "drop" });
        }}
        onUse={(id) => void change(() => actions.openWith(id))}
        onRename={(id, next) => change(() => actions.rename(id, next))}
        onDelete={(id) => void change(() => actions.remove(id))}
      />
    );
  }

  if (view.kind === "preview") {
    const { template } = view;
    return (
      <>
        <h1 className="text-hero font-light">Here&apos;s your board</h1>
        <p className="mt-3 max-w-[60ch] text-lead text-slate">Shown with practice teams. Your games use your teams and their colors.</p>
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            if (await change(() => actions.keep(name, template))) {
              setView({ kind: "list" });
              window.scrollTo(0, 0);
            }
          }}
        >
          <LineInput
            label="Name this board"
            value={name}
            maxLength={BOARD_NAME_MAX}
            className="mt-6 max-w-[30rem]"
            onChange={(event) => setName(event.target.value)}
          />
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <Button type="submit" className="min-h-14 px-8 text-lead" disabled={saving || !name.trim()}>
              Save board
            </Button>
            <Button variant="quiet" disabled={saving} onClick={() => setView({ kind: "drop" })}>
              Try another file
            </Button>
          </div>
        </form>
        {error ? (
          <p role="alert" className="mt-4 text-danger">
            {error}
          </p>
        ) : null}
        <h2 className="mt-block text-title">What it copied</h2>
        <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-body text-slate">
          {templateSummary(template).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <BoardPicture template={template} label="Your board, with the practice teams" className="mt-4" />
      </>
    );
  }

  return (
    <>
      <h1 className="text-hero font-light">Upload your old board</h1>
      <p className="mt-3 max-w-[60ch] text-lead text-slate">
        A photo or PDF of a board you used before. StatCast copies its rows or boxes, its cells, its fonts and lines, and where your storylines go. Colors
        always come from your teams.
      </p>
      <div className="mt-block max-w-[44rem]">
        {view.kind === "reading" ? (
          <Working label="Reading your board" hint="This takes about half a minute." />
        ) : (
          <>
            <UploadRow
              title="Drop a photo or PDF of your board"
              hint="One board at a time. Add as many as you like."
              action="Choose a file"
              onFiles={(files) => void read(files)}
            />
            {view.error ? (
              <p role="alert" className="mt-4 text-danger">
                {view.error}
              </p>
            ) : null}
            <p className="mt-4 text-slate">Your file is read to learn the layout, then deleted.</p>
            {boards.length ? (
              <Button variant="quiet" className="mt-4 -ml-3" onClick={() => setView({ kind: "list" })}>
                See your boards
              </Button>
            ) : null}
          </>
        )}
      </div>
    </>
  );
}
