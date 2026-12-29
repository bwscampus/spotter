"use client";

import { useState } from "react";
import { UploadRow } from "@/components/ds/Boxes";
import { Button } from "@/components/ds/Button";
import { Working } from "@/components/ds/Working";
import type { BoardTeams } from "@/lib/server/repo/live";
import { READING_BOARD } from "@/lib/waiting";
import { sportLabel } from "@/lib/rosters/types";
import { compose, type BoardFacts } from "@/lib/yourBoard/compose";
import { isBoardLayout } from "@/lib/live/template";
import { BoardPreview, type SavedTeam, type Try } from "./BoardPreview";
import { BoardsList, type MyBoardItem } from "./BoardsList";
import { Designs } from "./Designs";
import { readBoard } from "./readBoard";

// Your boards (SPEC, Upload your own template; Jed, Dec 7: several, each with a
// name; Dec 6: "StatCast should use team colors no matter what"). One file goes
// to /api/my-board/read, which answers the old board's layout; the preview draws
// it blank, or with two saved teams (Jed, Dec 29), and takes notes for a redo
// (Jed, Dec 28); Save board keeps it under its name, and Edit opens it again. With no old board, one of our designs starts it.

export type BoardsAnswer = { ok: true; boards: MyBoardItem[] } | { ok: false; message: string };
export type BoardActions = {
  keep: (name: string, facts: BoardFacts) => Promise<BoardsAnswer>;
  /** Saves changes to a board that's already saved. */
  change: (id: string, name: string, facts: BoardFacts) => Promise<BoardsAnswer>;
  /** Two saved teams as a board draws them, or null when they didn't load. */
  teams: (sport: string, awayId: string, homeId: string) => Promise<BoardTeams | null>;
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

export function MyBoard({
  saved,
  teams,
  upload,
  back,
  actions,
}: {
  saved: MyBoardItem[];
  teams: readonly SavedTeam[];
  upload: boolean;
  back: string | null;
  actions: BoardActions;
}) {
  const [boards, setBoards] = useState(saved);
  const [view, setView] = useState<View>({ kind: upload || saved.length === 0 ? "drop" : "list" });
  /** The saved board being changed, or null for a new one. */
  const [editing, setEditing] = useState<MyBoardItem | null>(null);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** The first try, from a file or a design of ours. */
  const open = (file: File | null, { facts, layout, asked, notDone }: Try) => {
    if (editing && layout.sport !== editing.template.sport) {
      // Said now, not after the redos: a board's sport can't change.
      const [is, was] = [layout.sport, editing.template.sport].map((sport) => sportLabel(sport)?.toLowerCase() ?? "another sport");
      setView({
        kind: "drop",
        error: `That file reads as a ${is} board, and this one is for ${was}. Upload the ${was} one, or cancel and add it as a new board.`,
      });
      return;
    }
    setName(
      editing?.name ??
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

  const edit = (board: MyBoardItem) => {
    setEditing(board);
    setError(null);
    window.scrollTo(0, 0);
    if (!board.facts || !isBoardLayout(board.template)) {
      // Saved before boards could be edited: there's nothing to start a change from but its file.
      setView({ kind: "drop" });
      return;
    }
    setName(board.name);
    setView({ kind: "preview", file: null, tries: [{ facts: board.facts, layout: board.template, asked: [], notDone: [] }] });
  };
  /** Back to the list, or to the upload box when there's no list. */
  const leave = () => {
    setEditing(null);
    setError(null);
    setView({ kind: boards.length ? "list" : "drop" });
    window.scrollTo(0, 0);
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
            setEditing(null);
            setView({ kind: "drop" });
          }}
          onEdit={edit}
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
          from={file ? "file" : editing ? "board" : "design"}
          editing={editing !== null}
          teams={teams}
          loadTeams={actions.teams}
          name={name}
          saving={saving}
          error={error}
          onName={setName}
          onRedo={(facts, changes) => readBoard(file, { facts, changes })}
          onTry={(next) => setView({ kind: "preview", file, tries: [...tries, next] })}
          onSave={async (facts) => {
            if (await change(() => (editing ? actions.change(editing.id, name, facts) : actions.keep(name, facts)))) {
              setEditing(null);
              setView({ kind: "list" });
              window.scrollTo(0, 0);
            }
          }}
          onBack={() => (editing ? leave() : setView({ kind: "drop" }))}
        />
      </div>
    );
  }

  return (
    <div className={PAGE}>
      <h1 className="text-hero font-light">{editing ? `Edit ${editing.name}` : "Upload your old board"}</h1>
      <p className="mt-3 max-w-[60ch] text-lead text-slate">
        {editing
          ? "This one was saved before boards could be edited. Upload its photo or PDF again, then change what you like. What you save replaces it."
          : "A photo or PDF of a board you used before. StatCast copies where everything goes and how it looks. Colors always come from your teams."}
      </p>
      <div className="mt-block max-w-[44rem]">
        {view.kind === "reading" ? (
          <Working {...READING_BOARD} />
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
              <Button variant="quiet" className="mt-4 -ml-3" onClick={leave}>
                {editing ? "Cancel" : "See your boards"}
              </Button>
            ) : null}
          </>
        )}
      </div>
      {view.kind === "reading" || editing ? null : <Designs onUse={use} />}
    </div>
  );
}
