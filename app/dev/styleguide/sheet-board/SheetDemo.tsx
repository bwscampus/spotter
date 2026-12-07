"use client";

import { TemplateBoard } from "@/components/live/layouts/TemplateBoard";
import type { BoardProps } from "@/components/live/parts";
import type { BoardTemplate } from "@/lib/live/template";
import { practicePlayerId } from "@/lib/practice/liveTeams";
import { MockLive } from "../test-board/MockLive";

const OPEN = practicePlayerId("comets", "13");
const HEARD = { line: "posts up, spins baseline. Bucket, Tuipulotu!", name: "Tuipulotu" };

/** A one-team sheet of rows: blank tally columns, sound-it-out names, team facts along the bottom. */
export const SHEET: BoardTemplate = {
  sport: "basketball",
  stats: [],
  columns: 2,
  order: "number",
  units: false,
  notes: "small",
  lines: "heavy",
  corners: "square",
  type: "bold",
  density: "tight",
  sheet: {
    rows: true,
    cells: [
      { kind: "number", width: 9 },
      { kind: "name", width: 28 },
      { kind: "position", width: 5 },
      { kind: "grade", width: 7 },
      { kind: "notes", width: 24 },
      { kind: "stats", width: 27 },
    ],
    blanks: ["Fouls", "3PTM", "FTM", "FTA"],
    stories: "bottom",
    sounds: true,
    fill: true,
    fonts: { title: "archivo-black", number: "archivo-black", name: "verdana", notes: "verdana", stories: "comfortaa" },
  },
};

/** The sheet board with the made-up practice teams: ?open=1 has a name just said. */
export function SheetDemo({ open }: { open: boolean }) {
  return <MockLive Board={Board} arrange={arrange} side={false} micOn={open} heard={open ? HEARD : undefined} open={open ? OPEN : undefined} />;
}
const Board = (props: BoardProps) => <TemplateBoard {...props} template={SHEET} />;
const arrange = () => undefined;
