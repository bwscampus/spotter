import { OKONKWO, WHITFORD } from "@/lib/site/samples";
import { SectionTitle } from "../parts";
import { StaticBox, StaticOpenBox } from "../StaticBox";

const STEP_HEAD = "mt-2 mb-0 font-sb-cond text-2xl leading-[1.15] font-bold";
const STEP_BODY = "mt-2 mb-4 text-base leading-[1.55] text-sb-ink-2";

function StepNumber({ n }: { n: number }) {
  return <div className="font-sb-mono text-[13px] font-semibold text-sb-stamp">STEP {n}</div>;
}

// A roster as it might arrive, in a fixed-width face so the columns line up.
const ROSTER_LINES: ReadonlyArray<[string, string, string, string]> = [
  ["2", "Lindqvist, Kai", "CB Sr", "LIND-kvist"],
  ["9", "Adeyemi-Walsh, T.", "S  Jr", "?"],
  ["11", "Okonkwo, Luis", "LB Sr", "oh-KONG-kwoh"],
  ["32", "Marchetti, Ben", "LB Jr", "mar-KET-ee"],
];

/** The three steps, each with a small picture of that step. */
export function HowSteps() {
  return (
    <div data-rise="" className="mt-[clamp(64px,7vw,96px)]">
      <SectionTitle>How it works</SectionTitle>
      <div className="mt-7 grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] border-t-2 border-sb-ink">
        <div className="border-b border-sb-ink py-[22px] pr-[22px] pb-[26px] min-[980px]:border-r min-[980px]:border-b-0">
          <StepNumber n={1} />
          <h3 className={STEP_HEAD}>Upload rosters and stats</h3>
          <p className={STEP_BODY}>Any format: MaxPreps printouts, school PDFs, a coach&apos;s spreadsheet, a phone photo.</p>
          <div className="overflow-x-auto border border-sb-ink bg-white p-3 font-sb-mono text-xs leading-[1.55]">
            <div className="border-b-2 border-sb-ink pb-[5px] font-semibold">HARBOR PREP · 2026 ROSTER</div>
            <table className="border-collapse whitespace-nowrap">
              <caption className="sr-only">A sample roster as uploaded</caption>
              <tbody>
                {ROSTER_LINES.map(([no, name, pos, say]) => (
                  <tr key={no}>
                    <td className="pr-2">{no}</td>
                    <td className="pr-3">{name}</td>
                    <td className="pr-3">{pos}</td>
                    <td className={say === "?" ? "font-semibold text-sb-stamp" : ""}>{say === "?" ? "? (no pronunciation)" : say}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="border-b border-sb-ink py-[22px] pb-[26px] min-[980px]:border-r min-[980px]:border-b-0 min-[980px]:px-[22px]">
          <StepNumber n={2} />
          <h3 className={STEP_HEAD}>Check the names</h3>
          <p className={STEP_BODY}>Blanks get flagged. Ask the coach, type it once, done for the season.</p>
          <div className="flex flex-col gap-1.5">
            <StaticBox player={OKONKWO} size={17} />
            <div className="border-2 border-dashed border-sb-stamp bg-white px-3 py-2.5 font-sb-board text-sm">
              <b>#9 ADEYEMI-WALSH</b>
              <label htmlFor="home-say" className="mt-1 block text-[13px] text-sb-ink-2">
                Not on the roster. How do you say it?
              </label>
              <input
                id="home-say"
                type="text"
                placeholder="ah-DAY-yeh-mee WALSH"
                className="mt-[5px] box-border h-11 w-full border border-sb-ink bg-white px-2 font-sb-board text-[15px] text-sb-ink"
              />
            </div>
          </div>
        </div>
        <div className="py-[22px] pb-[26px] min-[980px]:pl-[22px]">
          <StepNumber n={3} />
          <h3 className={STEP_HEAD}>Call the game</h3>
          <p className={STEP_BODY}>Talk like you always do. Say a name and the tile opens on the spot.</p>
          <div className="pr-1.5 pb-1.5">
            <StaticOpenBox player={WHITFORD} size={12} />
          </div>
        </div>
      </div>
    </div>
  );
}
