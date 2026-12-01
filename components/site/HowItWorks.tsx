import type { ReactNode } from "react";
import { APP_NAME } from "@/lib/brand";
import { HARBOR_PREP, VALLEY_RIDGE, WHITFORD } from "@/lib/site/samples";
import { SiteBand } from "./parts";
import { RatingToy } from "./RatingToy";
import { StaticOpenBox } from "./StaticBox";

// =============================================================================
// The five steps on /how-it-works (design: W-How). Each step is words on the
// left and a small picture of that step on the right. Everything pictured is
// made up: Valley Ridge and Harbor Prep.
// =============================================================================

const BODY = "mt-3.5 mb-0 text-lg leading-[1.6] text-sb-ink-2";
const PICTURE = "min-w-0 flex-[1.3_1_min(460px,100%)]";

function Step({ n, title, children, picture, last = false }: { n: number; title: string; children: ReactNode; picture: ReactNode; last?: boolean }) {
  return (
    <li data-rise="" className={`flex flex-wrap gap-x-[clamp(32px,5vw,72px)] gap-y-7 py-[clamp(48px,6vw,88px)] ${last ? "" : "border-b border-sb-ink"}`}>
      <div className="min-w-0 flex-[1_1_340px]">
        <div aria-hidden="true" className="font-sb-cond text-[64px] leading-none font-bold text-sb-stamp">
          {n}
        </div>
        <h2 className="mt-2 mb-0 font-sb-cond text-[clamp(30px,3.2vw,42px)] leading-[1.05] font-bold">
          <span className="sr-only">Step {n}: </span>
          {title}
        </h2>
        {children}
      </div>
      {picture}
    </li>
  );
}

const FILE_KINDS: ReadonlyArray<[string, string]> = [
  ["PDF", "MaxPreps printouts, school rosters"],
  ["PHOTO", "A phone picture of a handwritten roster"],
  ["SPREADSHEET", "A coach's .xlsx or .csv stat sheet"],
  ["PASTED TEXT", "Copy a table from a website or email"],
];

function UploadPicture() {
  return (
    <div className={`${PICTURE} grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] content-start gap-3 border-2 border-dashed border-sb-ink bg-sb-paper-2 p-[22px]`}>
      {FILE_KINDS.map(([kind, what]) => (
        <div key={kind} className="border border-sb-ink bg-white p-3.5">
          <div className="font-sb-mono text-[13px] font-bold text-sb-stamp">{kind}</div>
          <div className="mt-1.5 font-semibold">{what}</div>
        </div>
      ))}
      <div className="col-span-full border-t border-sb-ink pt-3 font-sb-mono text-sm font-medium text-sb-ink-2">
        VR_roster.pdf · VR_season_stats.pdf · HP_roster.jpg · HP_stats.csv
      </div>
    </div>
  );
}

const CELL = "px-2.5 py-[9px]";
const FLAG = `${CELL} font-bold text-sb-warn`;

function ReviewPicture() {
  return (
    <div className={`${PICTURE} self-start overflow-x-auto border-2 border-sb-ink bg-white`}>
      <SiteBand left="HARBOR PREP · REVIEW" right="3 TO CHECK" />
      <table className="w-full min-w-[520px] border-collapse font-sb-board text-[15px]">
        <caption className="sr-only">A sample roster review, with three rows flagged</caption>
        <thead>
          <tr className="text-left font-sb-mono text-xs">
            {["#", "NAME", "SAY IT", "CHECK"].map((head) => (
              <th key={head} scope="col" className="border-b-2 border-sb-ink px-2.5 py-2 font-semibold">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-sb-rule">
            <td className={`${CELL} font-bold`}>11</td>
            <td className={CELL}>
              Luis <b>OKONKWO</b>
            </td>
            <td className={`${CELL} text-sb-stamp`}>
              oh-<b>KONG</b>-kwoh
            </td>
            <td className={`${CELL} text-sb-ink-2`}>From roster</td>
          </tr>
          <tr className="border-b border-sb-rule bg-sb-warn-fill">
            <td className={`${CELL} font-bold`}>9</td>
            <td className={CELL}>
              Tobi <b>ADEYEMI-WALSH</b>
            </td>
            <td className="px-2.5 py-1.5">
              <label htmlFor="how-say" className="sr-only">
                Pronunciation for Tobi Adeyemi-Walsh
              </label>
              <input
                id="how-say"
                type="text"
                placeholder="e.g. kass-teh-YAH-no"
                className="box-border h-11 w-full border border-sb-warn bg-white px-2 font-sb-board text-[15px] text-sb-ink"
              />
            </td>
            <td className={FLAG}>Add pronunciation</td>
          </tr>
          <tr className="border-b border-sb-rule bg-sb-warn-fill">
            <td className={`${CELL} font-bold`}>0 · 00</td>
            <td className={CELL}>Two players</td>
            <td className={`${CELL} text-sb-ink-2`}>kept separate</td>
            <td className={FLAG}>Confirm both</td>
          </tr>
          <tr className="bg-sb-warn-fill">
            <td className={`${CELL} font-bold`}>?</td>
            <td className={CELL}>J. Morrow (in stats only)</td>
            <td className={`${CELL} text-sb-ink-2`}>-</td>
            <td className={FLAG}>Match to roster</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

// A source names the team and the day of the upload, never a file: file names are not kept.
const STORY_GROUPS: ReadonlyArray<{ name: string; color: string | null; rows: ReadonlyArray<[string, string, string]> }> = [
  {
    name: "VALLEY RIDGE",
    color: VALLEY_RIDGE,
    rows: [
      ["MILESTONE", "Castellano 57 yards from 1,000", "Valley Ridge stats, Nov 29"],
      ["STREAK", "Whitford: TD pass in 9 straight", "Valley Ridge stats, Nov 29"],
    ],
  },
  { name: "HARBOR PREP", color: HARBOR_PREP, rows: [["LEADER", "Okonkwo 1.5 sacks from the record", "Harbor Prep stats, Nov 29"]] },
  { name: "THE GAME", color: null, rows: [["SERIES", "Harbor Prep won the last three", "Your note"]] },
];

function StoriesPicture() {
  return (
    <div className={`${PICTURE} self-start border-2 border-sb-ink bg-white`}>
      {STORY_GROUPS.map((group) => (
        <div key={group.name}>
          <div
            className={`flex justify-between px-3 py-[7px] font-sb-cond text-sm font-bold tracking-[.05em] text-white ${group.color ? "" : "bg-sb-ink-2"}`}
            style={group.color ? { backgroundColor: group.color } : undefined}
          >
            <span>{group.name}</span>
            <span>{group.rows.length}</span>
          </div>
          {group.rows.map(([kind, headline, source]) => (
            <div key={headline} className="flex items-start gap-3 border-b border-sb-rule px-3 py-2.5 last:border-b-0">
              <span className="flex-none border border-sb-ink px-1.5 py-0.5 font-sb-mono text-xs font-semibold">{kind}</span>
              <div>
                <div className="font-sb-cond text-[21px] leading-[1.1] font-bold">{headline}</div>
                <div className="mt-[3px] text-[15px] text-sb-ink-2">{source}</div>
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

const KEYS: ReadonlyArray<[string, string, boolean]> = [
  ["Tab", "Flip possession. Offense always on top.", true],
  ["X", "Close the newest box if it caught the wrong player.", true],
  ["CLICK", "Open any player yourself, mic or not.", false],
];

function LivePicture() {
  return (
    <div className={`${PICTURE} flex flex-col gap-2.5`}>
      <div className="border-2 border-sb-ink bg-white px-4 pt-4 pb-[22px]">
        <div className="max-w-[20em] text-[17px]">
          <StaticOpenBox player={WHITFORD} size={17} newest />
        </div>
      </div>
      <div className="bg-sb-ink px-3.5 py-3 font-sb-board text-base text-white">Heard: &quot;Play action, Whitford…&quot;</div>
    </div>
  );
}

const SPOTTED: ReadonlyArray<[string, number, string]> = [
  ["Whitford", 14, VALLEY_RIDGE],
  ["Castellano", 11, VALLEY_RIDGE],
  ["Okonkwo", 9, HARBOR_PREP],
  ["Mensah", 7, HARBOR_PREP],
];

function RecapPicture() {
  return (
    <div className={`${PICTURE} self-start border-2 border-sb-ink bg-white`}>
      <SiteBand left="RECAP · VALLEY RIDGE 28, HARBOR PREP 24" />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-[18px] p-4">
        <div>
          <div className="font-sb-mono text-xs font-semibold">NAMES SPOTTED MOST</div>
          {SPOTTED.map(([name, count, color]) => (
            <div key={name} className="mt-2 grid grid-cols-[96px_1fr_28px] items-center gap-2 text-[15px]">
              <span className="font-bold">{name}</span>
              <span className="h-3 bg-sb-rule-2">
                <span className="block h-full" style={{ width: `${Math.round((count / 14) * 100)}%`, backgroundColor: color }} />
              </span>
              <span className="text-right font-sb-mono">{count}</span>
            </div>
          ))}
        </div>
        <div>
          <div className="font-sb-mono text-xs font-semibold">STORYLINES USED</div>
          <ul className="mt-2 mb-0 pl-[18px] text-[15px] leading-[1.6]">
            <li>Castellano 57 yards from 1,000</li>
            <li>Whitford: TD pass in 9 straight</li>
            <li className="text-sb-ink-3">Harbor Prep won the last three (not used)</li>
          </ul>
          <div className="mt-3 font-sb-mono text-xs font-semibold">HOW DID IT GO?</div>
          <RatingToy />
        </div>
      </div>
    </div>
  );
}

export function HowItWorksSteps() {
  return (
    <ol className="m-0 list-none p-0">
      <Step n={1} title="Upload what the schools send you" picture={<UploadPicture />}>
        <p className={BODY}>
          Rosters, season stats and schedules, in whatever shape they arrive. {APP_NAME} reads every player, number, position and stat line for both teams.
        </p>
        <p className="mt-3 mb-0 font-sb-mono text-[15px] leading-normal font-semibold">Files are read, then deleted. We never store them.</p>
      </Step>
      <Step n={2} title="Review rosters and add pronunciations" picture={<ReviewPicture />}>
        <p className={BODY}>
          You see the roster as a table. Anything that needs a look is flagged: a name in the stats but not on the roster, two players on one number, a
          player with no pronunciation.
        </p>
        <p className="mt-3 mb-0 text-lg leading-[1.6] text-sb-ink-2">
          Ask the coach, type the respelling once (stressed syllable in caps), and it&apos;s saved for every game against that team. {APP_NAME} never
          guesses at a name.
        </p>
      </Step>
      <Step n={3} title="Get your board and storylines" picture={<StoriesPicture />}>
        <p className={BODY}>
          Pick a layout (position boxes, formation, number order). {APP_NAME} builds the board and writes storylines from your uploads: milestones,
          leaders, streaks, recent form, series history. Each one says which upload it came from.
        </p>
        <p className="mt-3 mb-0 text-lg leading-[1.6] text-sb-ink-2">Pin the ones you want, hide the rest, edit any of them. Print it as a sheet, or open it live.</p>
      </Step>
      <Step n={4} title="Call the game" picture={<LivePicture />}>
        <p className={BODY}>
          Run a quick mic check, go full screen, and talk the way you always do. When you say a name, his box opens on the spot, pronunciation first, with
          his storyline highlighted. Nothing on the board moves.
        </p>
        <dl className="mt-[18px] mb-0 border-t-2 border-sb-ink text-base">
          {KEYS.map(([key, what, isKey]) => (
            <div key={key} className="grid grid-cols-[84px_1fr] gap-3 border-b border-sb-ink py-2.5">
              <dt className={isKey ? "" : "font-sb-mono text-sm font-semibold"}>
                {isKey ? <kbd className="border border-sb-ink bg-white px-2 py-0.5 font-sb-mono text-sm font-bold">{key}</kbd> : key}
              </dt>
              <dd className="m-0">{what}</dd>
            </div>
          ))}
        </dl>
      </Step>
      <Step n={5} title="Get the post-game recap" picture={<RecapPicture />} last>
        <p className={BODY}>
          Which names came up most, which storylines you used, and a quick 1 to 5 rating. Flag a wrong fact with one tap so it gets fixed before your next
          game.
        </p>
      </Step>
    </ol>
  );
}
