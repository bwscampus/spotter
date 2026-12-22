"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { TopBar, TranscriptBar } from "@/components/live/Frame";
import { cn } from "@/lib/utils";
import type { LiveTeam } from "@/lib/live/board";
import { PrepBoard, type View } from "./PrepBoard";
import { GAMES, OPENED, SPORTS, type Sport, type Team } from "./teams";

const nothing = () => {};
const bar = (t: Team) => ({ school: t.school, mascot: t.mascot, textColor: t.color }) as LiveTeam;

/** ?sport=...&view=boxes|rows&open=1 (one per team) or open=<ids>. Click a player to open one; Esc closes the newest. */
export function PrepDemo() {
  const query = useSearchParams();
  const asked = query.get("sport") as Sport;
  const sport = SPORTS.includes(asked) ? asked : "basketball";
  const start = query.get("open");
  const [view, setView] = useState<View>(query.get("view") === "rows" ? "rows" : "boxes");
  const [open, setOpen] = useState<string[]>(start === "1" ? OPENED[sport] : (start?.split(",") ?? []));
  const [done, setDone] = useState<number[]>([]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen((o) => o.slice(0, -1));
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, []);
  const game = GAMES[sport];
  return (
    <div
      data-live-board
      data-prep-demo
      className="grid h-dvh grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden bg-surface text-ink"
    >
      <TopBar
        away={bar(game.away)}
        home={bar(game.home)}
        neutral={false}
        mic={{ status: "off", graph: null }}
        listening={false}
        fullScreen={false}
        menuOpen={false}
        onMic={nothing}
        onFullScreen={nothing}
        onMenu={nothing}
        onEnd={nothing}
        menuButton={null}
        before={
          <div role="group" aria-label="Board view" className="flex shrink-0 border border-edge">
            {(["boxes", "rows"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => setView(v)}
                className={cn("min-h-10 px-3 text-body font-medium", view === v ? "bg-ink text-surface" : "bg-surface text-ink")}
              >
                {v === "boxes" ? "Boxes" : "Rows"}
              </button>
            ))}
          </div>
        }
      />
      <PrepBoard
        game={game}
        view={view}
        open={open}
        onOpen={(id) => setOpen((o) => [...o, id].slice(-3))}
        onClose={(id) => setOpen((o) => o.filter((x) => x !== id))}
        done={done}
        onDone={(i) => setDone((d) => (d.includes(i) ? d.filter((x) => x !== i) : [...d, i]))}
      />
      <TranscriptBar error={null} />
    </div>
  );
}
