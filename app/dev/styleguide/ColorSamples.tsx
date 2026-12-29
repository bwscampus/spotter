"use client";

import { useState } from "react";
import { ColorLine } from "@/components/ds/ColorLine";

/** The team color line, empty and picked. */
export function ColorSamples() {
  const [none, setNone] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>("#1d4e89");
  return (
    <>
      <ColorLine label="Team color" value={none} onChange={setNone} />
      <ColorLine label="Lakeview color" value={picked} onChange={setPicked} />
    </>
  );
}
