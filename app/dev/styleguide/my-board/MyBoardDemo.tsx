"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { UploadRow } from "@/components/ds/Boxes";
import { Button, ButtonLink } from "@/components/ds/Button";
import { BottomBar, TopBar } from "@/components/ds/Chrome";
import { ProfileButton } from "@/components/ds/ProfileButton";
import { NavTabs } from "@/components/ds/Tabs";
import { Working } from "@/components/ds/Working";
import { BoardCanvas } from "@/components/landing/BoardCanvas";
import { TemplateBoard } from "@/components/live/layouts/TemplateBoard";
import { templateSummary, type BoardTemplate } from "@/lib/live/template";
import { PRACTICE_BOARD } from "@/lib/practice/liveTeams";
import { LineInput } from "@/components/ds/LineInput";
import { READING_BOARD } from "@/lib/waiting";
import { PRESETS } from "@/lib/yourBoard/presets";
import { sampleTabs, sampleUser } from "../sample";
import { SHEET } from "../sheet-board/SheetDemo";
import { BoardsList } from "@/components/myBoard/BoardsList";

// Fake reading: nothing is sent or stored. Two made-up old boards' looks.

type View = "list" | "drop" | "reading" | "preview" | "failed";

const LOOKS: Record<"1" | "2", BoardTemplate> = {
  "1": {
    sport: "basketball",
    stats: ["PPG", "RPG", "APG", "FG%"],
    columns: 3,
    order: "number",
    units: false,
    notes: "small",
    lines: "heavy",
    corners: "square",
    type: "condensed",
    density: "tight",
  },
  "2": {
    sport: "basketball",
    stats: ["PPG", "APG", "SPG"],
    columns: 4,
    order: "roster",
    units: false,
    notes: "large",
    lines: "thin",
    corners: "round",
    type: "bold",
    density: "roomy",
  },
};

export function MyBoardDemo() {
  const params = useSearchParams();
  const look = params.get("look") === "sheet" ? SHEET : LOOKS[params.get("look") === "2" ? "2" : "1"];
  const asked = params.get("state") as View | null;
  const [view, setView] = useState<View>(asked && ["list", "drop", "reading", "preview", "failed"].includes(asked) ? asked : "drop");
  const read = () => {
    setView("reading");
    setTimeout(() => setView("preview"), 2500);
  };

  return (
    <div className="bg-booth flex min-h-screen flex-col">
      <TopBar
        tabs={<NavTabs items={sampleTabs} current="Games" label="Main" />}
        actions={
          <>
            <ButtonLink href="/dev/styleguide/create-game">Create game</ButtonLink>
            <ProfileButton initials={sampleUser.initials} />
          </>
        }
      />
      <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-block pb-block">
        {view === "list" ? null : <h1 className="text-hero font-light">{view === "preview" ? "Here's your board" : "Upload your old board"}</h1>}
        {view === "list" ? (
          <BoardsList
            busy={false}
            error={null}
            back={null}
            onEdit={() => setView("preview")}
            onUse={() => undefined}
            onRename={async () => true}
            onDelete={() => undefined}
            onUpload={() => setView("drop")}
            boards={[
              { id: "1", name: "Girls hoops sheet", template: SHEET, opensWith: true, facts: PRESETS.basketball[0].facts },
              { id: "2", name: "Playoff boxes", template: LOOKS["1"], opensWith: false, facts: PRESETS.basketball[0].facts },
              { id: "3", name: "Big notes board", template: LOOKS["2"], opensWith: false, facts: PRESETS.basketball[0].facts },
            ]}
          />
        ) : view === "preview" ? (
          <>
            <p className="mt-3 max-w-[60ch] text-lead text-slate">Shown with practice teams. Your games use your teams and their colors.</p>
            <LineInput label="Name this board" defaultValue="Girls hoops sheet" className="mt-6 max-w-[30rem]" />
            <div className="mt-6 flex flex-wrap items-center gap-4">
              <Button className="min-h-14 px-8 text-lead" onClick={() => setView("list")}>
                Save board
              </Button>
              <Button variant="quiet" onClick={() => setView("drop")}>
                Try another file
              </Button>
            </div>
            <h2 className="mt-block text-title">What it copied</h2>
            <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-body text-slate">
              {templateSummary(look).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <BoardCanvas label="Your board, with the practice teams" className="mt-4 aspect-[1280/800] w-full border border-rule bg-page">
              <div className="h-[800px] w-[1280px] bg-page p-2 text-left text-ink">
                <TemplateBoard away={PRACTICE_BOARD.away} home={PRACTICE_BOARD.home} template={look} />
              </div>
            </BoardCanvas>
          </>
        ) : (
          <>
            <p className="mt-3 max-w-[60ch] text-lead text-slate">
              A photo or PDF of a board you used before. StatCast copies its stats, where players sit, its notes boxes and its look. Colors always come from
              your teams.
            </p>
            <div className="mt-block max-w-[44rem]">
              {view === "reading" ? (
                <Working {...READING_BOARD} />
              ) : (
                <>
                  <UploadRow
                    title="Drop a photo or PDF of your board"
                    hint="One board at a time. Add as many as you like."
                    action="Choose a file"
                    onFiles={read}
                  />
                  {view === "failed" ? (
                    <p role="alert" className="mt-4 text-danger">
                      That file didn&apos;t look like a board. Try a clearer photo of the whole page, or a PDF.
                    </p>
                  ) : null}
                  <p className="mt-4 text-slate">Your file is read to learn the layout, then deleted.</p>
                </>
              )}
            </div>
          </>
        )}
      </main>
      <BottomBar />
    </div>
  );
}
