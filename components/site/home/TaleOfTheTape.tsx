import { APP_NAME } from "@/lib/brand";
import { SiteBand } from "../parts";

// The founder's own prep time is his to state. Until Jed confirms the number, it stays a placeholder.
const ROWS: ReadonlyArray<[string, string, string]> = [
  ["Build the board", "MaxPreps, the local paper, a spreadsheet. [PLACEHOLDER: how long the founder's board took per game]", "Upload the rosters and stats. Check the names it flags."],
  ["Pronunciations", "Penciled in the margin, if you got to the coach in time.", "The biggest text on every tile. Saved for next time."],
  ["Finding #22 mid-play", "Scan the page while the ball's in the air.", "Say his name. His tile opens."],
  ["Storylines", "Highlighter and memory.", "Written up beside the board, with where each one came from."],
  ["A number changes", "Whiteout. Reprint.", "Fix it once on the tile."],
];

const CELL = "border-l border-sb-ink px-3.5 py-4";

/** The old way against the new, row by row. */
export function TaleOfTheTape() {
  const name = APP_NAME.toUpperCase();
  return (
    <div data-rise="">
      <SiteBand left="TALE OF THE TAPE" right={`YOUR THURSDAY NIGHT VS. ${name}`} />
      <div className="overflow-x-auto border-2 border-t-0 border-sb-ink" tabIndex={0} role="region" aria-label="The old way compared with the new">
        <table className="w-full min-w-[680px] border-collapse bg-sb-paper-2">
          <caption className="sr-only">Building a spotting board the old way, compared with {APP_NAME}</caption>
          <thead>
            <tr className="text-left font-sb-mono text-xs font-semibold">
              <td className="w-[22%] border-b-2 border-sb-ink px-3.5 py-3" />
              <th scope="col" className="border-b-2 border-l border-sb-ink px-3.5 py-3 font-semibold">
                THE OLD WAY
              </th>
              <th scope="col" className="border-b-2 border-l border-sb-ink px-3.5 py-3 font-semibold text-sb-stamp">
                {name}
              </th>
            </tr>
          </thead>
          <tbody className="text-[17px] leading-[1.45]">
            {ROWS.map(([task, before, after], index) => {
              const line = index < ROWS.length - 1 ? "border-b border-b-sb-ink" : "";
              return (
                <tr key={task}>
                  <th scope="row" className={`px-3.5 py-4 text-left font-sb-cond text-lg font-bold ${line}`}>
                    {task}
                  </th>
                  <td className={`${CELL} text-sb-ink-2 ${line}`}>{before}</td>
                  <td className={`${CELL} font-semibold ${line}`}>{after}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
