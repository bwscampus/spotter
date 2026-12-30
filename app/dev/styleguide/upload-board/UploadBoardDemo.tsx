"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo } from "react";
import { LiveScreen } from "@/components/live/LiveScreen";
import { cleanSavedBoard, type SavedBoard } from "@/lib/live/template";
import { compose } from "@/lib/yourBoard/compose";
import { ALL_PRESETS } from "@/lib/yourBoard/presets";
import { DESIGN_SPORTS, designGame } from "@/lib/practice/designTeams";
import { longNames } from "../fakeGames";

const yes = async () => true;
const stay = async () => ({ ok: false as const, message: "This is a sample game." });

/**
 * The real live screen with the designs' made-up teams: nothing is saved.
 *   ?spec={a saved board layout as JSON} or ?type=fb1 (one of lib/yourBoard/presets.ts); without one, the built-in board
 *   &sport=football|basketball|baseball|ice_hockey|volleyball (only without a spec: a layout has its own)
 *   &open=h12Merritt,r2Sato (player ids)
 *   &names=long (long surnames, schools and coaches: nothing may be cut)
 */
export function UploadBoardDemo() {
  const query = useSearchParams();
  const spec = query.get("spec");
  const type = query.get("type");
  const template = useMemo(() => {
    const preset = ALL_PRESETS.find((p) => p.id === type);
    return preset ? compose(preset.facts) : read(spec);
  }, [spec, type]);
  const sport = DESIGN_SPORTS.find((s) => s === (template?.sport ?? query.get("sport"))) ?? "basketball";
  const open = query.get("open");
  useEffect(() => {
    // Opened as a tap would, once the board's writer is listening.
    const timer = window.setTimeout(() => {
      for (const id of open?.split(",") ?? [])
        document.querySelector<HTMLElement>(`[data-player="${CSS.escape(id)}"]:not([data-open]) [data-face="rest"]`)?.click();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open]);
  const long = query.get("names") === "long";
  const game = useMemo(() => {
    const made = designGame(sport, template ? { id: "00000000-0000-4000-8000-000000000002", name: "Uploaded board", template } : null);
    return long ? longNames(made) : made;
  }, [sport, template, long]);
  if (spec && !template) return <p className="p-6">That layout can&apos;t be read.</p>;
  return <LiveScreen key={sport} game={game} endGame={stay} rememberLayout={yes} pickName={yes} saveOrder={yes} />;
}

function read(spec: string | null): SavedBoard["template"] | null {
  try {
    return spec ? cleanSavedBoard(JSON.parse(spec)) : null;
  } catch {
    return null;
  }
}
