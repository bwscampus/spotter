"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo } from "react";
import { LiveScreen } from "@/components/live/LiveScreen";
import { cleanTemplate, type BoardTemplate } from "@/lib/live/template";
import { DESIGN_SPORTS, designGame } from "../designTeams";

const yes = async () => true;
const stay = async () => ({ ok: false as const, message: "This is a sample game." });

/**
 * The real live screen with the designs' made-up teams: nothing is saved.
 *   ?spec={a saved board layout as JSON}; without one, the built-in board
 *   &sport=football|basketball|baseball|ice_hockey|volleyball (only without a spec: a layout has its own)
 *   &open=h12Merritt,r2Sato (player ids)
 */
export function UploadBoardDemo() {
  const query = useSearchParams();
  const spec = query.get("spec");
  const template = useMemo(() => read(spec), [spec]);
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
  const game = useMemo(
    () => designGame(sport, template ? { id: "00000000-0000-4000-8000-000000000002", name: "Uploaded board", template } : null),
    [sport, template],
  );
  if (spec && !template) return <p className="p-6">That layout can&apos;t be read.</p>;
  return <LiveScreen key={sport} game={game} endGame={stay} rememberLayout={yes} pickName={yes} saveOrder={yes} />;
}

function read(spec: string | null): BoardTemplate | null {
  try {
    return spec ? cleanTemplate(JSON.parse(spec)) : null;
  } catch {
    return null;
  }
}
