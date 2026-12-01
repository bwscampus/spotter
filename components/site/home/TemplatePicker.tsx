"use client";

import { useState } from "react";
import { TabPanel, Tabs } from "@/components/ds/Tabs";
import { TEMPLATE_SKETCHES, type TemplateSketch } from "@/lib/site/templates";
import { SectionTitle } from "../parts";

// The design's file-folder tabs: paper when closed, ink when open.
const TAB =
  "inline-flex min-h-11 cursor-pointer items-center border border-b-0 border-solid border-sb-ink bg-sb-rule-2 px-3.5 font-sb-sans text-sm font-semibold " +
  "text-sb-ink aria-selected:bg-sb-ink aria-selected:text-sb-paper";

/** A sketch of one template: grey bars where names go, a filled block for a starter's number. */
function Sketch({ sketch }: { sketch: TemplateSketch }) {
  return (
    <div aria-hidden="true" className="grid min-w-0 flex-[1.6_1_min(520px,100%)] items-start gap-2" style={{ gridTemplateColumns: `repeat(${sketch.cols}, minmax(0, 1fr))` }}>
      {sketch.groups.map((group, groupIndex) => (
        <div key={groupIndex} className="border-2 bg-white" style={{ gridColumn: group.place, borderColor: group.color }}>
          <div className="truncate px-[7px] py-[5px] font-sb-cond text-[11px] leading-none font-bold tracking-[.08em] text-white" style={{ backgroundColor: group.color }}>
            {group.name}
          </div>
          <div className="grid gap-1 p-1" style={{ gridTemplateColumns: `repeat(${group.cols}, minmax(0, 1fr))` }}>
            {Array.from({ length: group.tiles }, (_, tile) => (
              <div key={tile} className="flex border border-sb-ink" style={{ height: group.height }}>
                <span
                  className="w-[30%] max-w-[34px]"
                  style={{ backgroundColor: tile < group.starters ? group.color : "#ffffff", boxShadow: `inset 0 0 0 2px ${group.color}` }}
                />
                <span className="flex flex-1 flex-col justify-center gap-1 px-1.5">
                  <span className="h-1.5 bg-sb-ink" />
                  <span className="h-1 w-[65%] bg-sb-rule-3" />
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** "Pick a pro board layout": six tabs, each with a sketch and a sentence. */
export function TemplatePicker() {
  const [current, setCurrent] = useState(TEMPLATE_SKETCHES[0].id);
  return (
    <div data-rise="">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <SectionTitle>Pick a pro board layout.</SectionTitle>
        <p className="m-0 font-sb-mono text-sm font-medium text-sb-ink-3">Your own layout: coming soon</p>
      </div>
      <div className="mt-6 [&>[role=tablist]]:flex [&>[role=tablist]]:flex-wrap [&>[role=tablist]]:gap-1">
        <Tabs label="Board templates" idBase="tpl" tabs={TEMPLATE_SKETCHES} value={current} onChange={setCurrent} tabClass={TAB} />
      </div>
      {TEMPLATE_SKETCHES.map((sketch) => (
        <TabPanel key={sketch.id} idBase="tpl" id={sketch.id} current={sketch.id === current}>
          <div className="flex flex-wrap items-start gap-x-10 gap-y-6 border-2 border-sb-ink bg-sb-paper-2 p-5">
            <Sketch sketch={sketch} />
            <div className="min-w-0 flex-[1_1_280px]">
              <h3 className="m-0 font-sb-cond text-2xl leading-[1.15] font-bold">{sketch.title}</h3>
              <p className="mt-2.5 mb-0 text-base leading-[1.55] text-sb-ink-2">{sketch.body}</p>
            </div>
          </div>
        </TabPanel>
      ))}
      <p className="mt-5 mb-0 text-base leading-[1.55] text-sb-ink-2">
        <b className="text-sb-ink">Sports:</b> football, basketball, ice hockey, volleyball and baseball. Call something else? Tell us when you sign up.
      </p>
    </div>
  );
}
