"use client";

import { sendFeedback } from "@/app/actions/feedback";
import { OneQuestion } from "@/components/feedback/OneQuestion";
import { TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { UploadRow } from "@/components/ds/Boxes";
import { Button } from "@/components/ds/Button";
import { Working } from "@/components/ds/Working";
import type { PlayerRow } from "@/lib/players";
import { useHydrated } from "@/lib/useHydrated";
import { cn } from "@/lib/utils";
import { reading, UPDATING_TEAM, whatsGiven, type Given } from "@/lib/waiting";
import { StatsOffer } from "@/components/onboarding/StatsOffer";
import { isOnlyLink, ONLY_A_LINK } from "@/lib/uploadWhy";
import type { RosterChanges } from "@/lib/teamUpdate";
import { PlayersGrid, type PlayerActions } from "./PlayersGrid";
import { WhatChanges } from "./WhatChanges";

// =============================================================================
// A team's own page (SPEC, "Individual Team Section"; Jed, Dec 1). No
// sub-header: the team's name and year large at the top left, then the players
// on the left and the color, coach and storylines on the right (Jed, Dec 30).
// Over the players is one upload row that takes any file (the upload engine
// decides what it is) and the privacy line. A roster dropped on a team that has
// players asks whether it's a new roster or players to add, and says first what
// a new one would take off and change (Dec 30: never lose the person's work
// silently).
// =============================================================================

export type UpdateMode = "replace" | "add";

/** What to ask before what was read is saved: a roster for a team that has players, or stats for one with none. */
export type UploadQuestion = { kind: "roster"; changes: RosterChanges } | { kind: "stats"; players: string[] };

export type TeamUpload = {
  /** Reads the files, and says what to ask, if anything. Nothing is saved yet. `players`: how many the team has now. */
  read: (upload: {
    files: File[];
    text: string | null;
    players: number;
    signal: AbortSignal;
  }) => Promise<{ ok: true; ask: UploadQuestion | null } | { ok: false; message: string; again?: boolean }>;
  /** Saves what was read to the team. `mode` only matters for a roster. */
  apply: (mode: UpdateMode) => Promise<{ ok: true; players: PlayerRow[]; notes: string[] } | { ok: false; message: string; again?: boolean }>;
};

export type UploadView =
  | { kind: "idle" }
  | { kind: "reading"; step: "read"; given: Given }
  | { kind: "reading"; step: "save" }
  | { kind: "ask"; about: UploadQuestion }
  /** `again`: what to do over, when what was dropped or read is still good. */
  | { kind: "failed"; message: string; again?: () => void };

const PRIVACY = "Your files are read to build your board, then deleted.";

export function TeamPage({
  title,
  players: initial,
  actions,
  upload,
  initialView = { kind: "idle" },
  initialNotes = [],
  teamInfo,
}: {
  /** "Lakeview Lakers 2026-27" */
  title: string;
  players: PlayerRow[];
  actions: PlayerActions;
  upload: TeamUpload;
  initialView?: UploadView;
  initialNotes?: string[];
  /** The team's color, coach and storylines, right of the players (Jed, Dec 30). */
  teamInfo?: ReactNode;
}) {
  const [view, setView] = useState<UploadView>(initialView);
  const [players, setPlayers] = useState(initial);
  const [count, setCount] = useState(initial.length);
  const [notes, setNotes] = useState<string[]>(initialNotes);
  // A new grid after an upload: its players are new, and so is its undo history.
  const [version, setVersion] = useState(0);
  const hydrated = useHydrated();
  const readingNow = useRef<AbortController | null>(null);
  useEffect(() => () => readingNow.current?.abort(), []);

  async function save(mode: UpdateMode) {
    setView({ kind: "reading", step: "save" });
    const saved = await upload.apply(mode);
    if (!saved.ok) {
      setView({ kind: "failed", message: saved.message, again: saved.again ? () => void save(mode) : undefined });
      return;
    }
    setPlayers(saved.players);
    setCount(saved.players.length);
    setNotes(saved.notes);
    setVersion((v) => v + 1);
    setView({ kind: "idle" });
  }

  async function take(files: File[], text: string | null) {
    if (text !== null && isOnlyLink(text)) {
      setView({ kind: "failed", message: ONLY_A_LINK });
      return;
    }
    const mine = new AbortController();
    readingNow.current = mine;
    setView({ kind: "reading", step: "read", given: whatsGiven(files) });
    const read = await upload.read({ files, text, players: count, signal: mine.signal });
    // Cancelled, or the page moved on: whatever came back isn't wanted.
    if (mine.signal.aborted) return;
    if (!read.ok) setView({ kind: "failed", message: read.message, again: read.again ? () => void take(files, text) : undefined });
    else if (read.ask) setView({ kind: "ask", about: read.ask });
    else await save("replace");
  }

  function stopReading() {
    readingNow.current?.abort();
    setView({ kind: "idle" });
  }

  // A file or text pasted anywhere on the page (outside a cell being edited) counts as an upload.
  const waiting = view.kind === "idle" || view.kind === "failed";
  useEffect(() => {
    if (!waiting || !hydrated) return;
    const onPaste = (event: ClipboardEvent) => {
      if ((event.target as HTMLElement | null)?.closest("input, textarea")) return;
      const files = [...(event.clipboardData?.files ?? [])];
      const text = event.clipboardData?.getData("text/plain")?.trim() ?? "";
      if (files.length === 0 && text === "") return;
      event.preventDefault();
      void take(files, files.length === 0 ? text : null);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  return (
    <>
      <h1 className="text-hero font-light text-balance">{title}</h1>
      <div className={cn("mt-8 grid gap-x-10 gap-y-block", teamInfo && "min-[1180px]:grid-cols-[minmax(0,1fr)_19rem]")}>
        <div className="min-w-0">
          <div>
            {view.kind === "reading" ? (
              <>
                <Working key={view.step} {...(view.step === "read" ? reading(view.given) : UPDATING_TEAM)} />
                {view.step === "read" ? (
                  <Button variant="quiet" className="mt-4 -ml-3" onClick={stopReading}>
                    Cancel
                  </Button>
                ) : null}
              </>
            ) : view.kind === "ask" && view.about.kind === "stats" ? (
              <StatsOffer players={view.about.players} onUse={() => void save("replace")} onOther={() => setView({ kind: "idle" })} />
            ) : view.kind === "ask" && view.about.kind === "roster" ? (
              <div role="group" aria-labelledby="roster-question">
                <p id="roster-question" className="text-title">
                  Is this a new roster, or players to add to this one?
                </p>
                <WhatChanges changes={view.about.changes} players={count} />
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <Button onClick={() => void save("replace")}>New roster</Button>
                  <Button variant="glass" onClick={() => void save("add")}>
                    Add to this roster
                  </Button>
                  <Button variant="quiet" onClick={() => setView({ kind: "idle" })}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <>
                {view.kind === "failed" ? (
                  <>
                    <p role="alert" className="mb-4 flex items-start gap-2 text-danger">
                      <TriangleAlert aria-hidden="true" className="mt-1 size-5 shrink-0" />
                      {/* A line for each file, when they had different troubles. */}
                      <span className="min-w-0 break-words whitespace-pre-line">{view.message}</span>
                    </p>
                    {view.again ? (
                      <Button className="mb-6" onClick={view.again}>
                        Try again
                      </Button>
                    ) : (
                      <OneQuestion className="mb-6" question="What were you trying to upload?" onSend={(answer) => sendFeedback("upload", answer)} />
                    )}
                  </>
                ) : null}
                <UploadRow
                  title={view.kind === "failed" ? "Try another file" : "Drop a file to update this team"}
                  hint="A roster, stats or a schedule. PDF, photo, spreadsheet or Word file. Or paste it."
                  onFiles={(files) => void take(files, null)}
                  onText={(text) => void take([], text)}
                  disabled={!hydrated}
                />
                <p className="mt-3 text-slate">{PRIVACY}</p>
              </>
            )}
          </div>

          <div className="mt-4">
            <PlayersGrid key={version} players={players} actions={actions} notes={notes} onCount={setCount} />
          </div>
        </div>
        {teamInfo}
      </div>
    </>
  );
}
