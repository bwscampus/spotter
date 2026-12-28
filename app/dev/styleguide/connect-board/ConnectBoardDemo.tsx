"use client";

import { X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { UploadRow } from "@/components/ds/Boxes";
import { Button, ButtonLink } from "@/components/ds/Button";
import { BottomBar, TopBar } from "@/components/ds/Chrome";
import { LineArea, LineInput } from "@/components/ds/LineInput";
import { ProfileButton } from "@/components/ds/ProfileButton";
import { LineTabs, NavTabs } from "@/components/ds/Tabs";
import { Working } from "@/components/ds/Working";
import { BoardCanvas } from "@/components/landing/BoardCanvas";
import { YourBoard } from "@/components/live/yours/YourBoard";
import { sportLabel } from "@/lib/rosters/types";
import { cn } from "@/lib/utils";
import { compose, type BoardFacts } from "@/lib/yourBoard/compose";
import type { BoardLayout } from "@/lib/yourBoard/layout";
import { PRESETS } from "@/lib/yourBoard/presets";
import { designGame, DESIGN_SPORTS, type DesignSport } from "../designTeams";
import { sampleTabs, sampleUser } from "../sample";
import { BoardWithNotes, type Spot } from "./BoardWithNotes";

// Fake reading and redoing: nothing is sent or stored.

const MAX_REDOS = 5;
const NOTE_MAX = 300;

type Note = { spot: Spot | null; text: string };
type Version = { layout: BoardLayout; asked: string[] };
type View = "drop" | "reading" | "preview";

const FIRST = PRESETS.basketball.find((p) => p.id === "bb3")!.facts;
/** The same board after the sample notes: storylines down the outside, assists before rebounds. */
const SECOND: BoardFacts = {
  ...FIRST,
  parts: FIRST.parts.filter((p) => p.has !== "storylines").map((p) => (p.has === "players" ? { ...p, across: 3 } : p)),
  player: { ...FIRST.player, stats: ["PTS", "AST", "REB", "FG%", "FT%"] },
};
const layoutOf = (facts: BoardFacts) => compose(facts)!;

const ORDINAL = ["First try", "Second try", "Third try", "Fourth try", "Fifth try", "Sixth try"] as const;

export function ConnectBoardDemo() {
  const state = useSearchParams().get("state");
  return <Demo key={state} state={state} />;
}

function Demo({ state }: { state: string | null }) {
  const start: View = ["preview", "note", "notes", "redoing", "redone"].includes(state ?? "") ? "preview" : state === "reading" ? "reading" : "drop";
  const [view, setView] = useState<View>(start);
  const [sport, setSport] = useState<DesignSport>("basketball");
  const [versions, setVersions] = useState<Version[]>(() => [
    { layout: layoutOf(FIRST), asked: [] },
    ...(state === "redone"
      ? [{ layout: layoutOf(SECOND), asked: ["These go down the outside edge on mine.", "Assists come before rebounds.", "Three across, not four."] }]
      : []),
  ]);

  useEffect(() => {
    if (view !== "reading") return;
    const timer = window.setTimeout(() => setView("preview"), 2500);
    return () => window.clearTimeout(timer);
  }, [view]);

  return (
    <div className="flex min-h-screen flex-col bg-booth">
      <TopBar
        tabs={<NavTabs items={sampleTabs} current="Games" label="Main" />}
        actions={
          <>
            <ButtonLink href="/dev/styleguide/create-game">Create game</ButtonLink>
            <ProfileButton initials={sampleUser.initials} />
          </>
        }
      />
      <main className={cn("mx-auto w-full flex-1 px-gutter pb-block", view === "preview" ? "max-w-[1440px] pt-6" : "max-w-[1120px] pt-block")}>
        {view === "preview" ? (
          <Preview
            key={sport}
            sport={sport}
            versions={versions}
            state={state}
            onVersion={(version) => setVersions((all) => [...all, version])}
            onBack={() => setView("drop")}
          />
        ) : (
          <>
            <h1 className="text-hero font-light">Upload your old board</h1>
            <p className="mt-3 max-w-[60ch] text-lead text-slate">
              A photo or PDF of a board you used before. StatCast copies where everything goes and how it looks. Colors always come from your teams.
            </p>
            <div className="mt-block max-w-[44rem]">
              {view === "reading" ? (
                <Working label="Reading your board" hint="This takes about a minute." />
              ) : (
                <>
                  <UploadRow
                    title="Drop a photo or PDF of your board"
                    hint="One board at a time. Add as many as you like."
                    action="Choose a file"
                    onFiles={() => setView("reading")}
                  />
                  <p className="mt-4 text-slate">Your file is read to learn the layout, then deleted.</p>
                </>
              )}
            </div>
            {view === "drop" ? (
              <Designs
                sport={sport}
                onSport={setSport}
                onUse={(layout) => {
                  setVersions([{ layout, asked: [] }]);
                  setView("preview");
                }}
              />
            ) : null}
          </>
        )}
      </main>
      <BottomBar />
    </div>
  );
}

function Designs({ sport, onSport, onUse }: { sport: DesignSport; onSport: (sport: DesignSport) => void; onUse: (layout: BoardLayout) => void }) {
  const game = useMemo(() => designGame(sport, null), [sport]);
  const names = DESIGN_SPORTS.map((s) => sportLabel(s) ?? s);
  return (
    <section id="designs" className="mt-section" aria-labelledby="designs-title">
      <h2 id="designs-title" className="text-heading font-light">
        Or start from one of our designs
      </h2>
      <div className="mt-4">
        <LineTabs options={names} value={sportLabel(sport) ?? sport} onChange={(name) => onSport(DESIGN_SPORTS[names.indexOf(name)])} label="Sport" />
      </div>
      <ul className="mt-6 grid grid-cols-2 gap-x-6 gap-y-10">
        {PRESETS[sport].map((design) => {
          const layout = compose(design.facts);
          return layout ? (
            <li key={design.id}>
              <BoardCanvas label={`${design.name}, with made-up teams`} className="aspect-[1280/800] w-full border border-rule">
                <div inert className="h-[800px] w-[1280px] bg-page p-2 text-left text-ink">
                  <YourBoard away={game.away} home={game.home} rail={game.rail} layout={layout} />
                </div>
              </BoardCanvas>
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

const SAMPLE = (find: (about: string) => boolean, text: string) => ({ find, text });
const SAMPLES = [
  SAMPLE((about) => /storylines/i.test(about), "These go down the outside edge on mine."),
  SAMPLE((about) => /^Player/.test(about), "Assists come before rebounds."),
];

function Preview({
  sport,
  versions,
  state,
  onVersion,
  onBack,
}: {
  sport: DesignSport;
  versions: Version[];
  state: string | null;
  onVersion: (version: Version) => void;
  onBack: () => void;
}) {
  const game = useMemo(() => designGame(sport, null), [sport]);
  const [at, setAt] = useState(versions.length - 1);
  const [notes, setNotes] = useState<Note[]>([]);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [text, setText] = useState("");
  const [redoing, setRedoing] = useState(state === "redoing");
  const writing = useRef<HTMLDivElement | null>(null);
  const left = MAX_REDOS - (versions.length - 1);
  const version = versions[at];

  // The mockup's notes for ?state=note, notes and redoing, put on real boxes once the board is drawn.
  useEffect(() => {
    if (!["note", "notes", "redoing"].includes(state ?? "")) return;
    const timer = window.setTimeout(() => {
      const boxes = [...document.querySelectorAll<HTMLButtonElement>('[aria-label^="Comment on "]')];
      const found = SAMPLES.flatMap(({ find, text }) => {
        const box = boxes.find((b) => find(b.getAttribute("aria-label")!.slice(11)));
        return box ? [{ box, text }] : [];
      });
      if (state === "note") {
        found[0]?.box.click();
        setText(found[0]?.text ?? "");
      } else {
        const ids = [...document.querySelectorAll<HTMLElement>("[data-yb]")];
        setNotes([
          ...found.map(({ box, text }) => {
            const about = box.getAttribute("aria-label")!.slice(11);
            const r = box.getBoundingClientRect();
            const id = ids.find((el) => Math.abs(el.getBoundingClientRect().left - r.left) < 2 && Math.abs(el.getBoundingClientRect().top - r.top) < 2)!.dataset
              .yb!;
            return { spot: { id, about }, text };
          }),
          { spot: null, text: "Three across, not four." },
        ]);
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [state]);

  useEffect(() => {
    if (spot) writing.current?.querySelector("textarea")?.focus();
  }, [spot]);

  const add = () => {
    if (!text.trim()) return;
    setNotes((all) => [...all, { spot, text: text.trim() }]);
    setSpot(null);
    setText("");
  };
  const redo = () => {
    setRedoing(true);
    const asked = notes.map((n) => n.text);
    window.setTimeout(() => {
      onVersion({ layout: sport === "basketball" ? layoutOf(SECOND) : version.layout, asked });
      setAt(versions.length);
      setNotes([]);
      setRedoing(false);
    }, 3000);
  };
  const numbers = new Map(notes.flatMap((note, i) => (note.spot ? [[note.spot.id, i + 1] as const] : [])));
  const player = spot?.about.startsWith("Player:");

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <div>
          <h1 className="text-display font-light">Here&apos;s your board</h1>
          <p className="mt-1 text-slate">Shown with made-up teams. Your games use your teams and their colors.</p>
        </div>
        <form className="flex items-end gap-4" onSubmit={(event) => event.preventDefault()}>
          <LineInput label="Name this board" defaultValue={`${sportLabel(sport)} board`} className="w-[16rem]" />
          <Button type="submit" variant={notes.length || redoing ? "glass" : "primary"} className="shrink-0 px-8" disabled={redoing}>
            Save board
          </Button>
          <Button variant="quiet" className="shrink-0" disabled={redoing} onClick={onBack}>
            Start over
          </Button>
        </form>
      </div>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_20rem] items-start gap-8">
        <BoardWithNotes key={at} layout={version.layout} game={game} picked={spot?.id ?? null} numbers={numbers} onPick={redoing ? undefined : setSpot} />
        <div>
          {versions.length > 1 ? (
            <div className="mb-3">
              <LineTabs
                label="Versions of your board"
                options={versions.map((_, i) => ORDINAL[i])}
                value={ORDINAL[at]}
                onChange={(name) => {
                  setAt(ORDINAL.indexOf(name));
                  setNotes([]);
                  setSpot(null);
                }}
              />
            </div>
          ) : null}
          {redoing ? (
            <Working label="Redoing your board" hint="It takes about a minute. Your first try is kept." />
          ) : (
            <>
              <h2 className="text-title font-medium">Something not right?</h2>
              {notes.length ? null : (
                <p className="mt-1 text-slate">
                  {version.asked.length && !notes.length
                    ? "This is the board with your changes."
                    : "Click any box on the board and say what to change, or just write it here."}
                </p>
              )}
              {version.asked.length && !notes.length ? (
                <ul className="mt-2 list-disc pl-5 text-slate">
                  {version.asked.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              ) : null}
              {notes.length ? (
                <ol className="mt-4 border-t border-rule">
                  {notes.map((note, i) => (
                    <li key={`${i}-${note.text}`} className="flex items-start gap-3 border-b border-rule py-3">
                      <span className="grid size-7 shrink-0 place-items-center rounded-pill bg-azure leading-none font-medium text-on-azure">{i + 1}</span>
                      <p className="min-w-0 flex-1">
                        <span className="block text-slate">{note.spot?.about ?? "The whole board"}</span>
                        {note.text}
                      </p>
                      <button
                        type="button"
                        aria-label={`Remove note ${i + 1}`}
                        className="-my-2 -mr-2 grid size-12 shrink-0 place-items-center rounded-pill text-slate hover:bg-ink/[0.07] hover:text-ink"
                        onClick={() => setNotes((all) => all.filter((_, n) => n !== i))}
                      >
                        <X aria-hidden="true" className="size-5" />
                      </button>
                    </li>
                  ))}
                </ol>
              ) : null}
              {notes.length ? (
                <div className="mt-4">
                  <Button className="min-h-14 w-full text-lead" onClick={redo}>
                    Redo my board
                  </Button>
                  <p className="mt-2 text-slate">{left === 1 ? "This is the last redo for this file." : `${left} redos left for this file.`}</p>
                </div>
              ) : null}
              {left > 0 ? (
                <div ref={writing} className="mt-4">
                  <LineArea
                    label={spot?.about ?? (notes.length ? "Anything else?" : "The whole board")}
                    hint={player ? "Every player's box changes the same way." : undefined}
                    placeholder={spot ? "What should change here?" : "Bigger names, fewer stats…"}
                    className="[&_textarea]:min-h-20"
                    maxLength={NOTE_MAX}
                    value={text}
                    onChange={(event) => setText(event.target.value)}
                  />
                  <div className="mt-2 flex gap-2">
                    <Button variant="glass" disabled={!text.trim()} onClick={add}>
                      Add note
                    </Button>
                    {spot ? (
                      <Button
                        variant="quiet"
                        onClick={() => {
                          setSpot(null);
                          setText("");
                        }}
                      >
                        Cancel
                      </Button>
                    ) : null}
                  </div>
                </div>
              ) : (
                <p className="mt-4">That was the last redo for this file. Save the try you like best, or upload the file again.</p>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
