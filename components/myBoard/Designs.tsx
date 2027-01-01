"use client";

import { useState } from "react";
import { Button } from "@/components/ds/Button";
import { LineTabs } from "@/components/ds/Tabs";
import { DESIGN_SPORTS } from "@/lib/practice/designTeams";
import { sportLabel } from "@/lib/rosters/types";
import { compose } from "@/lib/yourBoard/compose";
import type { BoardLayout } from "@/lib/yourBoard/layout";
import { PRESETS } from "@/lib/yourBoard/presets";
import { BoardPicture } from "./BoardsList";

const SPORTS = DESIGN_SPORTS.map((code) => ({ code, name: sportLabel(code) ?? code }));

/** Our own designs, for someone with no old board (Jed, Dec 28). One opens in the same preview an upload does. */
export function Designs({ onUse }: { onUse: (layout: BoardLayout) => void }) {
  const [sport, setSport] = useState(SPORTS.find((s) => s.code === "basketball") ?? SPORTS[0]);
  return (
    <section className="mt-section" aria-labelledby="designs-title">
      <h2 id="designs-title" className="text-heading font-light">
        Or start from one of our designs
      </h2>
      <div className="mt-4">
        <LineTabs options={SPORTS.map((s) => s.name)} value={sport.name} onChange={(name) => setSport(SPORTS.find((s) => s.name === name)!)} label="Sport" />
      </div>
      <ul className="mt-6 grid grid-cols-2 gap-x-6 gap-y-10 max-md:grid-cols-1">
        {PRESETS[sport.code].map((design) => {
          const layout = compose(design.facts);
          return layout ? (
            <li key={design.id}>
              <BoardPicture template={layout} label={`${design.name}, blank`} />
              <div className="mt-2 flex items-center justify-between gap-4">
                <h3 className="text-lead font-medium">{design.name}</h3>
                <Button variant="glass" className="shrink-0" aria-label={`Use this design: ${design.name}`} onClick={() => onUse(layout)}>
                  Use this design
                </Button>
              </div>
            </li>
          ) : null;
        })}
      </ul>
    </section>
  );
}
