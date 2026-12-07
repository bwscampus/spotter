"use client";

import { useState } from "react";
import { UploadRow } from "@/components/ds/Boxes";
import { Button, ButtonLink } from "@/components/ds/Button";
import { Working } from "@/components/ds/Working";
import { BoardCanvas } from "@/components/landing/BoardCanvas";
import { TemplateBoard } from "@/components/live/layouts/TemplateBoard";
import { GAMES_PATH } from "@/lib/nav";
import { cleanTemplate, templateSummary, type BoardTemplate } from "@/lib/live/template";
import { PRACTICE_BOARD } from "@/lib/practice/liveTeams";
import { sportLabel } from "@/lib/rosters/types";

// Upload your own board (SPEC, Upload your own template; Jed, Dec 6: one each,
// free; "StatCast should use team colors no matter what"). One file goes to
// /api/my-board/read, which answers the old board's layout; the preview draws
// it with the practice teams; Use this board saves it (keepBoard). Uploading
// again replaces it. The approved mockup is /dev/styleguide/my-board.

export type KeepBoard = (template: BoardTemplate) => Promise<{ ok: true; sport: string } | { ok: false; message: string }>;

const READ_FAILED = "That didn't come through. Try again in a moment.";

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

type View = { kind: "drop"; error?: string } | { kind: "reading" } | { kind: "preview"; template: BoardTemplate; saved: boolean; error?: string };

export function MyBoard({ saved, back, keep }: { saved: BoardTemplate | null; back: string | null; keep: KeepBoard }) {
  const [view, setView] = useState<View>({ kind: "drop" });
  const [saving, setSaving] = useState(false);

  const read = async (files: File[]) => {
    if (files.length !== 1) {
      setView({ kind: "drop", error: "Upload one board at a time." });
      return;
    }
    setView({ kind: "reading" });
    const answer = await readBoard(files[0]);
    setView(answer.ok ? { kind: "preview", template: answer.template, saved: false } : { kind: "drop", error: answer.message });
  };

  const use = async (template: BoardTemplate) => {
    if (saving) return;
    setSaving(true);
    const answer = await keep(template).catch(() => ({ ok: false as const, message: "Your board didn't save. Check your connection and try again." }));
    setSaving(false);
    setView(answer.ok ? { kind: "preview", template, saved: true } : { kind: "preview", template, saved: false, error: answer.message });
  };

  if (view.kind === "preview") {
    const { template } = view;
    const sport = (sportLabel(template.sport) ?? "").toLowerCase();
    return (
      <>
        <h1 className="text-hero font-light">Here&apos;s your board</h1>
        <p className="mt-3 max-w-[60ch] text-lead text-slate">Shown with practice teams. Your games use your teams and their colors.</p>
        <div className="mt-6 flex flex-wrap items-center gap-4">
          {view.saved ? (
            <>
              <p role="status" className="text-lead">
                Saved. Your {sport} games open with this board.
              </p>
              <ButtonLink href={back ?? GAMES_PATH}>{back ? "Back to your game" : "Go to Games"}</ButtonLink>
            </>
          ) : (
            <>
              <Button className="min-h-14 px-8 text-lead" disabled={saving} onClick={() => void use(template)}>
                Use this board
              </Button>
              <Button variant="quiet" disabled={saving} onClick={() => setView({ kind: "drop" })}>
                Try another file
              </Button>
            </>
          )}
        </div>
        {view.error ? (
          <p role="alert" className="mt-4 text-danger">
            {view.error}
          </p>
        ) : null}
        <h2 className="mt-block text-title">What it copied</h2>
        <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-body text-slate">
          {templateSummary(template).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <BoardCanvas label="Your board, with the practice teams" className="mt-4 aspect-[1280/800] w-full border border-rule bg-page">
          <div className="h-[800px] w-[1280px] bg-page p-2 text-left text-ink">
            <TemplateBoard away={PRACTICE_BOARD.away} home={PRACTICE_BOARD.home} template={template} />
          </div>
        </BoardCanvas>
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
              hint={saved ? "You have a board saved. A new one replaces it." : "One board. You can replace it any time."}
              action="Choose a file"
              onFiles={(files) => void read(files)}
            />
            {view.error ? (
              <p role="alert" className="mt-4 text-danger">
                {view.error}
              </p>
            ) : null}
            <p className="mt-4 text-slate">Your file is read to learn the layout, then deleted.</p>
          </>
        )}
      </div>
    </>
  );
}
