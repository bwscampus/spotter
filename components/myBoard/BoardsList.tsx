"use client";

import { useState } from "react";
import { Button, ButtonLink } from "@/components/ds/Button";
import { LineInput } from "@/components/ds/LineInput";
import { BoardCanvas } from "@/components/landing/BoardCanvas";
import { TemplateBoard } from "@/components/live/layouts/TemplateBoard";
import { YourBoard } from "@/components/live/yours/YourBoard";
import { BOARD_NAME_MAX, isBoardLayout, type SavedBoard } from "@/lib/live/template";
import { blankGame, type BoardGame } from "@/lib/practice/blankGame";
import { sportLabel } from "@/lib/rosters/types";
import { storiesOn } from "@/lib/storylines/types";
import { cn } from "@/lib/utils";
import type { BoardFacts } from "@/lib/yourBoard/compose";

export type MyBoardItem = SavedBoard & { opensWith: boolean; facts: BoardFacts };

/** A saved board of either kind. */
export function DrawnBoard({ template, game: { away, home, rail } }: { template: SavedBoard["template"]; game: BoardGame }) {
  return isBoardLayout(template) ? (
    <YourBoard away={away} home={home} rail={rail} layout={template} />
  ) : (
    <TemplateBoard away={away} home={home} template={template} stories={{ away: storiesOn(rail, "away"), home: storiesOn(rail, "home") }} />
  );
}

/** A board as it's drawn, blank: its boxes say what goes in them (Jed, Dec 29: "no placeholder teams for custom boards"). A picture: nothing in it can be pressed. */
export function BoardPicture({ template, label, className }: { template: SavedBoard["template"]; label: string; className?: string }) {
  return (
    <BoardCanvas label={label} className={cn("aspect-[1280/800] w-full border border-rule bg-page", className)}>
      <div inert className="h-[800px] w-[1280px] bg-page p-2 text-left text-ink">
        <DrawnBoard template={template} game={blankGame(template.sport)} />
      </div>
    </BoardCanvas>
  );
}

/** Your boards (Jed, Dec 7): the one a sport's games open with large, the rest two across. */
export function BoardsList({
  boards,
  busy,
  error,
  back,
  onUpload,
  onEdit,
  onUse,
  onRename,
  onDelete,
}: {
  boards: readonly MyBoardItem[];
  busy: boolean;
  error: string | null;
  /** The game they came from, after saving a board for it. */
  back: string | null;
  onUpload: () => void;
  /** Opens it in the preview, to change and save again (Jed, Dec 29). */
  onEdit: (board: MyBoardItem) => void;
  onUse: (id: string) => void;
  /** Answers whether it saved. */
  onRename: (id: string, name: string) => Promise<boolean>;
  onDelete: (id: string) => void;
}) {
  return (
    <>
      <h1 className="text-hero font-light">Your boards</h1>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-[60ch] text-lead text-slate">Pick the one your games open with. Any game can switch it from the … menu.</p>
        <div className="flex gap-3">
          {back ? (
            <ButtonLink href={back} className="min-h-14 px-8 text-lead">
              Back to your game
            </ButtonLink>
          ) : null}
          <Button variant={back ? "glass" : "primary"} className="min-h-14 px-8 text-lead" onClick={onUpload}>
            Upload a board
          </Button>
        </div>
      </div>
      {error ? (
        <p role="alert" className="mt-4 text-danger">
          {error}
        </p>
      ) : null}
      <ul className="mt-block grid grid-cols-2 gap-x-6 gap-y-10">
        {boards.map((board) => (
          <Item key={board.id} board={board} busy={busy} onEdit={onEdit} onUse={onUse} onRename={onRename} onDelete={onDelete} />
        ))}
      </ul>
    </>
  );
}

function Item({
  board,
  busy,
  onEdit,
  onUse,
  onRename,
  onDelete,
}: {
  board: MyBoardItem;
  busy: boolean;
  onEdit: (board: MyBoardItem) => void;
  onUse: (id: string) => void;
  onRename: (id: string, name: string) => Promise<boolean>;
  onDelete: (id: string) => void;
}) {
  const [asking, setAsking] = useState<"rename" | "delete" | null>(null);
  const [name, setName] = useState(board.name);
  const sport = sportLabel(board.template.sport) ?? "";
  return (
    <li className={board.opensWith ? "col-span-2" : undefined}>
      <div className="flex items-baseline gap-4">
        <h2 className="truncate text-title font-medium">{board.name}</h2>
        <span className="whitespace-nowrap text-slate">{board.opensWith ? `Your ${sport.toLowerCase()} games open with this` : sport}</span>
      </div>
      <BoardPicture template={board.template} label={`${board.name}, blank`} className="mt-2" />
      {asking === "rename" ? (
        <form
          className="mt-2 flex items-end gap-3"
          onSubmit={async (event) => {
            event.preventDefault();
            if (await onRename(board.id, name)) setAsking(null);
          }}
        >
          <LineInput
            label="Name"
            value={name}
            maxLength={BOARD_NAME_MAX}
            autoFocus
            className="max-w-[24rem] flex-1"
            onChange={(event) => setName(event.target.value)}
          />
          <Button type="submit" variant="glass" disabled={busy || !name.trim()}>
            Save name
          </Button>
          <Button variant="quiet" disabled={busy} onClick={() => setAsking(null)}>
            Cancel
          </Button>
        </form>
      ) : asking === "delete" ? (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <p>Delete {board.name}? It can&rsquo;t be undone.</p>
          <Button variant="glass" className="hover:border-danger hover:bg-danger/[0.06] hover:text-danger" disabled={busy} onClick={() => onDelete(board.id)}>
            Delete board
          </Button>
          <Button variant="quiet" disabled={busy} onClick={() => setAsking(null)}>
            Keep it
          </Button>
        </div>
      ) : (
        <div className="mt-2 flex gap-2">
          {board.opensWith ? null : (
            <Button variant="glass" disabled={busy} aria-label={`Use this board: ${board.name}`} onClick={() => onUse(board.id)}>
              Use this board
            </Button>
          )}
          <Button variant="glass" disabled={busy} aria-label={`Edit ${board.name}`} onClick={() => onEdit(board)}>
            Edit
          </Button>
          <Button
            variant="quiet"
            disabled={busy}
            aria-label={`Rename ${board.name}`}
            onClick={() => {
              setName(board.name);
              setAsking("rename");
            }}
          >
            Rename
          </Button>
          <Button variant="quiet" disabled={busy} aria-label={`Delete ${board.name}`} onClick={() => setAsking("delete")}>
            Delete
          </Button>
        </div>
      )}
    </li>
  );
}
