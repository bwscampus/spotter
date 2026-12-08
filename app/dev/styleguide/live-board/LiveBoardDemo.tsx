"use client";

import { useSearchParams } from "next/navigation";
import { BoardFrame } from "./board/BoardFrame";
import { SPORTS, type SportKey } from "./board/sports";

// Nothing here is real: no mic, no matching, no saving. The buttons and boxes
// only show where things go.
//   ?sport=basketball|football|volleyball|baseball|hockey
//   &layout=a|b|c (the sport's layouts)  &state=rest|open (two tiles open, mic on)
//   &menu=1 (the "..." menu open)  &end=1 (the "End this game?" check)

export function LiveBoardDemo() {
  const params = useSearchParams();
  const sport = SPORTS[(params.get("sport") ?? "basketball") as SportKey] ?? SPORTS.basketball;
  const layout = sport.layouts.find((l) => l.key === params.get("layout")) ?? sport.layouts[0];
  const open = params.get("state") === "open";
  const Layout = layout.Board;

  return (
    <BoardFrame
      away={sport.away}
      home={sport.home}
      today={sport.today}
      frame={{
        mic: open,
        menu: params.get("menu") === "1",
        ending: params.get("end") === "1",
        layouts: sport.layouts.map(({ key, name }) => ({ key, name })),
        layout: layout.key,
      }}
    >
      <Layout teams={[sport.away, sport.home]} open={open ? sport.open : []} />
    </BoardFrame>
  );
}
