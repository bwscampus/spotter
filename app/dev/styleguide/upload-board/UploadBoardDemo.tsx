"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo } from "react";
import { LiveScreen } from "@/components/live/LiveScreen";
import { cleanSavedBoard, type SavedBoard } from "@/lib/live/template";
import { compose } from "@/lib/yourBoard/compose";
import { ADDS, adding, edit } from "@/lib/yourBoard/edit";
import { blocksOf, type BoardLayout } from "@/lib/yourBoard/layout";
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
 *   &names=long, or longest (long surnames, schools and coaches: nothing may be cut)
 *   &add=leaders,results (boxes put on the board as Edit board does) &wide=0.6 (how wide the last of them is, next to the usual)
 */
export function UploadBoardDemo() {
  const query = useSearchParams();
  const spec = query.get("spec");
  const type = query.get("type");
  const [add, wide] = [query.get("add"), Number(query.get("wide")) || 1];
  const template = useMemo(() => {
    const preset = ALL_PRESETS.find((p) => p.id === type);
    const layout = preset ? compose(preset.facts) : null;
    return layout ? added(layout, add, wide) : read(spec);
  }, [spec, type, add, wide]);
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
  const names = query.get("names");
  const game = useMemo(() => {
    const made = designGame(sport, template ? { id: "00000000-0000-4000-8000-000000000002", name: "Uploaded board", template } : null);
    return names?.startsWith("long") ? longNames(made, names === "longest") : made;
  }, [sport, template, names]);
  if (spec && !template) return <p className="p-6">That layout can&apos;t be read.</p>;
  return <LiveScreen key={sport} game={game} endGame={stay} rememberLayout={yes} pickName={yes} saveOrder={yes} />;
}

function added(layout: BoardLayout, add: string | null, wide: number): BoardLayout {
  for (const what of ADDS.filter((fact) => add?.split(",").includes(fact))) layout = edit(layout, adding(layout, what)).layout;
  const last = blocksOf(layout.page).findLastIndex((block) => block.is === "facts" && block.shows.some((fact) => add?.split(",").includes(fact)));
  return wide === 1 || last < 0 ? layout : edit(layout, [{ do: "size", box: last + 1, way: "wider", times: wide }]).layout;
}

function read(spec: string | null): SavedBoard["template"] | null {
  try {
    return spec ? cleanSavedBoard(JSON.parse(spec)) : null;
  } catch {
    return null;
  }
}
