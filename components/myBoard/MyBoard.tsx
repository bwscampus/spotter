"use client";

import { useState } from "react";
import { UploadRow } from "@/components/ds/Boxes";
import { Button } from "@/components/ds/Button";
import { Working } from "@/components/ds/Working";
import { sportLabel } from "@/lib/rosters/types";
import { compose, type BoardFacts } from "@/lib/yourBoard/compose";
import type { BoardLayout } from "@/lib/yourBoard/layout";
import { BoardPreview, type Try } from "./BoardPreview";
import { BoardsList, type MyBoardItem } from "./BoardsList";
import { Designs } from "./Designs";
import { readBoard } from "./readBoard";

// Your boards (SPEC, Upload your own template; Jed, Dec 7: several, each with a
// name; Dec 6: "StatCast should use team colors no matter what"). One file goes
// to /api/my-board/read, which answers the old board's layout; the preview draws
// it with made-up teams and takes notes for a redo (Jed, Dec 28); Save board
// keeps it under its name. With no old board, one of our designs starts it.

export type BoardsAnswer = { ok: true; boards: MyBoardItem[] } | { ok: false; message: string };
export type BoardActions = {
  keep: (name: string, layout: BoardLayout) => Promise<BoardsAnswer>;
  openWith: (id: string) => Promise<BoardsAnswer>;
  rename: (id: string, name: string) => Promise<BoardsAnswer>;
  remove: (id: string) => Promise<BoardsAnswer>;
};

const NOT_SAVED = "That didn't save. Check your connection and try again.";

/** "Basketball board", or "Basketball board 2" when there's already one. */
export function suggestedName(sport: string, taken: readonly string[]): string {
  const base = `${sportLabel(sport) ?? "My"} board`;
  const used = new Set(taken.map((name) => name.toLowerCase()));
  for (let n = 1; ; n++) {
    const name = n === 1 ? base : `${base} ${n}`;
    if (!used.has(name.toLowerCase())) return name;
  }
}

type View = { kind: "list" } | { kind: "drop"; error?: string } | { kind: "reading" } | { kind: "preview"; file: File | null; tries: Try[] };

/** The list and the upload keep the site's usual width; the preview takes the whole screen. */
const PAGE = "mx-auto max-w-[1056px] pt-block";

export function MyBoard({ saved, upload, back, actions }: { saved: MyBoardItem[]; upload: boolean; back: string | null; actions: BoardActions }) {
  const [boards, setBoards] = useState(saved);
  const [view, setView] = useState<View>({ kind: upload || saved.length === 0 ? "drop" : "list" });
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** The first try, from a file or a design of ours. */
  const open = (file: File | null, { facts, layout, asked, notDone }: Try) => {
    setName(
      suggestedName(
        layout.sport,
        boards.map((board) => board.name),
      ),
    );
    setError(null);
    setView({ kind: "preview", file, tries: [{ facts, layout, asked, notDone }] });
    window.scrollTo(0, 0);
  };
  const use = (facts: BoardFacts) => {
    const layout = compose(facts);
    if (layout) open(null, { facts, layout, asked: [], notDone: [] });
  };

  const read = async (files: File[]) => {
    if (files.length !== 1) {
      setView({ kind: "drop", error: "Upload one board at a time." });
      return;
    }
    setView({ kind: "reading" });
    const answer = await readBoard(files[0]);
    if (answer.ok) open(files[0], { ...answer, asked: [] });
    else setView({ kind: "drop", error: answer.message });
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
      <div className={PAGE}>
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
      </div>
    );
  }

  if (view.kind === "preview") {
    const { file, tries } = view;
    return (
      <div className="pt-6">
        <BoardPreview
          tries={tries}
          fromFile={file !== null}
          name={name}
          saving={saving}
          error={error}
          onName={setName}
          onRedo={(facts, changes) => readBoard(file, { facts, changes })}
          onTry={(next) => setView({ kind: "preview", file, tries: [...tries, next] })}
          onSave={async (layout) => {
            if (await change(() => actions.keep(name, layout))) {
              setView({ kind: "list" });
              window.scrollTo(0, 0);
            }
          }}
          onBack={() => setView({ kind: "drop" })}
        />
      </div>
    );
  }

  return (
    <div className={PAGE}>
      <h1 className="text-hero font-light">Upload your old board</h1>
      <p className="mt-3 max-w-[60ch] text-lead text-slate">
        A photo or PDF of a board you used before. StatCast copies where everything goes and how it looks. Colors always come from your teams.
      </p>
      <div className="mt-block max-w-[44rem]">
        {view.kind === "reading" ? (
          <Working label="Reading your board" hint="This takes about a minute." />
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
      {view.kind === "reading" ? null : <Designs onUse={use} />}
    </div>
  );
}
