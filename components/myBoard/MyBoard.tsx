"use client";

import { useState } from "react";
import { UploadRow } from "@/components/ds/Boxes";
import { Button } from "@/components/ds/Button";
import { Working } from "@/components/ds/Working";
import type { BoardTeams } from "@/lib/server/repo/live";
import { BOARD_ACCEPT } from "@/lib/uploadAccept";
import { READING_BOARD } from "@/lib/waiting";
import { sportLabel } from "@/lib/rosters/types";
import type { SavedBoard } from "@/lib/live/template";
import { whyNotSaved } from "@/lib/whyNotSaved";
import { BoardPreview, type SavedTeam } from "./BoardPreview";
import { BoardsList, type MyBoardItem } from "./BoardsList";
import { Designs } from "./Designs";
import { changeBoard, readBoard } from "./readBoard";

// Your boards (SPEC, Upload your own template; Jed, Dec 7: several, each with a
// name; Dec 6: "StatCast should use team colors no matter what"). One file goes
// to /api/my-board/read, which answers the old board's layout; the preview draws
// it blank, or with two saved teams (Jed, Dec 29), and takes notes for a redo
// (Jed, Dec 28); Save board keeps it under its name, and Edit opens it again. With no old board, one of our designs starts it.

export type BoardsAnswer = { ok: true; boards: MyBoardItem[] } | { ok: false; message: string };
export type BoardActions = {
  keep: (name: string, layout: SavedBoard["template"]) => Promise<BoardsAnswer>;
  /** Saves changes to a board that's already saved. */
  change: (id: string, name: string, layout: SavedBoard["template"]) => Promise<BoardsAnswer>;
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

type View = { kind: "list" } | { kind: "drop"; error?: string } | { kind: "reading" } | { kind: "preview"; file: File | null; first: SavedBoard["template"] };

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
  const open = (file: File | null, layout: SavedBoard["template"]) => {
    setName(
      suggestedName(
        layout.sport,
        boards.map((board) => board.name),
      ),
    );
    setError(null);
    setView({ kind: "preview", file, first: layout });
    window.scrollTo(0, 0);
  };
  const edit = (board: MyBoardItem) => {
    setEditing(board);
    setError(null);
    window.scrollTo(0, 0);
    setName(board.name);
    setView({ kind: "preview", file: null, first: board.template });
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
    if (answer.ok) open(files[0], answer.layout);
    else setView({ kind: "drop", error: answer.message });
  };

  /** Runs one change; the boards are then what the server says they are. */
  const change = async (run: () => Promise<BoardsAnswer>): Promise<boolean> => {
    if (saving) return false;
    setSaving(true);
    setError(null);
    const answer = await run().catch(async () => ({ ok: false as const, message: await whyNotSaved(NOT_SAVED) }));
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
    const { file, first } = view;
    return (
      <div className="pt-6">
        <BoardPreview
          first={first}
          from={file ? "file" : editing ? "board" : "design"}
          editing={editing !== null}
          teams={teams}
          loadTeams={actions.teams}
          name={name}
          saving={saving}
          error={error}
          onName={setName}
          onRedo={(layout, changes) => changeBoard(file, layout, changes)}
          onSave={async (layout) => {
            const save = () => {
              if (!editing) return layout ? actions.keep(name, layout) : Promise.reject();
              return layout ? actions.change(editing.id, name, layout) : actions.rename(editing.id, name);
            };
            if (await change(save)) {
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
      <h1 className="text-hero font-light">Upload your old board</h1>
      <p className="mt-3 max-w-[60ch] text-lead text-slate">
        A photo or PDF of a board you used before. StatCast copies where everything goes and how it looks. Colors always come from your teams.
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
              accept={BOARD_ACCEPT}
              multiple={false}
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
                See your boards
              </Button>
            ) : null}
          </>
        )}
      </div>
      {view.kind === "reading" ? null : <Designs onUse={(layout) => open(null, layout)} />}
    </div>
  );
}
