"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ds/Button";
import { TranscriptBar } from "@/components/live/Frame";
import { MicGatePanel, useMicGate } from "@/components/live/MicGate";
import { createBoardWriter, type BoardWriter } from "@/components/live/boardWriter";
import { writeWords } from "@/components/live/heard";
import { builtInBoard } from "@/components/live/layouts";
import { useTrouble } from "@/components/live/useTrouble";
import { afterPaint } from "@/lib/afterPaint";
import { useMicrophone } from "@/lib/audio/useMicrophone";
import type { DeepgramResults } from "@/lib/deepgram/config";
import { useDeepgramStream } from "@/lib/deepgram/useDeepgramStream";
import { buildVoice, hear, keyClose, NO_WORDS, SETTLED, step, stretchOf, type Stretch, takeBack, type Opening, type Waiting } from "@/lib/live/voice";
import type { SpotOutcome } from "@/lib/matching/SpotterEngine";
import { PRACTICE_STEP } from "@/lib/practice/liveTeams";
import { PracticeBar } from "./PracticeBar";

// =============================================================================
// The practice step (Jed, Dec 6), before the first roster: the real board with
// the made-up practice teams, the real mic (our own screen first, SPEC, Live
// Screen) and the real matcher. Say three names, see their tiles open, then
// Continue. Skip is always there. Nothing is saved but that it's done:
// no counts, no game log. The approved mockup is /dev/styleguide/practice.
// =============================================================================

const { Board, arrange } = builtInBoard("basketball");
/** How many different names open before Continue. */
export const PRACTICE_GOAL = 3;
/** The most of what was heard the bottom bar keeps (the live board's own length). */
const HEARD_CHARS = 160;

export type FinishPractice = (next: string, skipped: boolean, said: number) => Promise<{ ok: true; goTo: string } | { ok: false }>;

export function Practice({ next, finish }: { next: string; finish: FinishPractice }) {
  const mic = useMicrophone();
  const micGate = useMicGate(mic, { menu: false });
  const voice = useMemo(() => buildVoice(PRACTICE_STEP.voice), []);
  const shown = useRef<string[]>([]);
  const waiting = useRef<Pick<Waiting, "held" | "deferred">>(SETTLED);
  const picks = useRef<ReadonlySet<string>>(new Set());

  // The names said out loud that opened a tile: each counts once, and a tap never does (Jed, Dec 7: "Voice only").
  const [said, setSaid] = useState(0);
  const names = useRef(new Set<string>());
  const writer = useRef<BoardWriter | null>(null);
  const boardRoot = useRef<HTMLElement | null>(null);
  /** Tiles the voice opened, with the other players the same words could have meant: Esc on one opened alone is a wrong match. */
  const namesakes = useRef(new Map<string, string[]>());
  useEffect(() => {
    if (!boardRoot.current) return;
    const made = createBoardWriter(boardRoot.current, { arrange, onClose: (id) => namesakes.current.delete(id) });
    writer.current = made;
    return () => {
      made.destroy();
      writer.current = null;
    };
  }, []);

  // The voice path, as on the live board (components/live/LiveScreen.tsx): synchronous attribute flips only.
  const heardFinal = useRef("");
  /** Writes what the matcher decided to the board, and answers the tiles it opened (or that a tap already had). */
  const apply = (outcome: SpotOutcome, words: DeepgramResults["channel"]["alternatives"][number]["words"], stretch: Stretch): Opening[] => {
    const decided = step(voice, shown.current, outcome, words, picks.current, { ...stretch, held: waiting.current.held, deferred: waiting.current.deferred });
    shown.current = decided.shown;
    waiting.current = { held: decided.held, deferred: decided.deferred };
    const board = writer.current;
    if (!board) return [];
    for (const id of decided.close) board.closePlayer(id, "board");
    const opened = decided.open.filter(
      (opening) => !(opening.again && board.openPlayers().includes(opening.id)) && board.openPlayer(opening.id, { scoring: opening.scoring }),
    );
    for (const opening of opened) namesakes.current.set(opening.id, opening.namesakes);
    return opened;
  };
  const onResults = (results: DeepgramResults, connectionId: number) => {
    const words = results.channel.alternatives[0]?.words ?? [];
    // Two players with the same last name open together: one name said.
    for (const { id, namesakes: others } of apply(hear(voice, results, connectionId), words, stretchOf(results, connectionId))) {
      names.current.add([id, ...others].sort().join(" "));
    }
    // Off the voice path: React draws the dots after paint.
    afterPaint(() => {
      setSaid(names.current.size);
      const text = (results.channel.alternatives[0]?.transcript ?? "").trim();
      const line = `${heardFinal.current} ${text}`.trim().slice(-HEARD_CHARS);
      if (results.is_final && text) heardFinal.current = line;
      const heard = document.querySelector<HTMLElement>("[data-practice-board] [data-heard]");
      if (heard) writeWords(heard, line);
    });
  };
  const connection = useDeepgramStream({
    graph: mic.graph,
    enabled: mic.status === "on",
    keyterms: voice.keyterms,
    boost: mic.source === "room",
    onResults: (results, _receivedAt, connectionId) => onResults(results, connectionId),
  });
  const trouble = useTrouble(mic.status === "on", connection, "Skip goes on without it.");

  // The live board's keys (components/live/LiveScreen.tsx): Esc and X close the newest tile, 2 and 3 the second and third newest.
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
    const slot = event.key === "Escape" || event.key === "x" || event.key === "X" ? 0 : event.key === "2" ? 1 : event.key === "3" ? 2 : null;
    const board = writer.current;
    if (slot === null || !board) return;
    if (event.key !== "Escape") event.preventDefault();
    const decided = keyClose(board.openPlayers(), slot, shown.current, namesakes.current);
    if (!decided) return;
    board.closeAt(slot, "key");
    if (decided.wrong !== null) apply(takeBack(voice, decided.wrong), [], NO_WORDS);
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState(false);
  const done = said >= PRACTICE_GOAL;
  const leave = async (skipped: boolean) => {
    if (leaving) return;
    setLeaving(true);
    setError(false);
    const answer = await finish(next, skipped, Math.min(said, PRACTICE_GOAL)).catch(() => ({ ok: false as const }));
    if (!answer.ok) {
      setLeaving(false);
      setError(true);
      return;
    }
    if (mic.status === "on" || mic.status === "starting") mic.toggle();
    window.location.assign(answer.goTo);
  };
  const micOn = mic.status === "on" || mic.status === "starting";

  return (
    <div data-live-board data-practice-board className="relative grid h-dvh w-full grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden bg-page text-ink">
      <PracticeBar said={said} goal={PRACTICE_GOAL} error={error}>
        {!done && !micOn && !micGate.panel ? (
          <Button variant="glass" onClick={micGate.onMic}>
            Turn on mic
          </Button>
        ) : null}
        {done ? (
          <Button disabled={leaving} onClick={() => void leave(false)}>
            Continue
          </Button>
        ) : (
          <Button variant="quiet" disabled={leaving} onClick={() => void leave(true)}>
            Skip
          </Button>
        )}
      </PracticeBar>
      <main ref={boardRoot} className="min-h-0 min-w-0 p-2" aria-label="Practice board">
        <Board away={PRACTICE_STEP.board.away} home={PRACTICE_STEP.board.home} />
      </main>
      <TranscriptBar error={micGate.error} micNote={micGate.note} trouble={trouble} micOn={mic.status === "on"} />
      {micGate.panel ? <MicGatePanel {...micGate.panel} /> : null}
    </div>
  );
}
