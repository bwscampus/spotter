import Link from "next/link";
import { Tag } from "@/components/ds/Tag";
import { HomeBox, TD } from "./parts";

const NEEDS: ReadonlyArray<[string, string]> = [
  ["Laptop", "Built for its screen"],
  ["Chrome or Edge", "A normal tab"],
  ["Internet", "Wifi or hotspot"],
  ["A mic", "Built-in works"],
];

const UPLOADS: ReadonlyArray<[string, string, "NEEDED" | "HELPS"]> = [
  ["Roster", "Names, numbers, positions", "NEEDED"],
  ["Season stats", "For box lines and storylines", "HELPS"],
  ["Schedule", "Results and what's next", "HELPS"],
];

/** The right side of a new account's Home (design: A-Home, new user): what game night needs, what to upload, and practice. */
export function NewUserAside({ upcomingCount }: { upcomingCount: number }) {
  return (
    <aside className="flex min-w-0 flex-[1_1_min(380px,100%)] flex-col gap-5">
      <HomeBox title="WHAT YOU NEED ON GAME NIGHT" id="home-need">
        <ul className="m-0 grid list-none grid-cols-2 p-0 min-[560px]:grid-cols-4">
          {NEEDS.map(([head, body]) => (
            <li key={head} className="border-r border-b border-sb-rule px-3 py-2.5 last:border-r-0">
              <b className="block font-sb-cond text-base font-bold">{head}</b>
              <span className="text-[13px] text-sb-ink-2">{body}</span>
            </li>
          ))}
        </ul>
        <p className="m-0 px-3 py-2 font-sb-mono text-[13px] font-medium text-sb-ink-2">Full screen hides your tabs and address bar.</p>
      </HomeBox>
      <HomeBox title="WHAT TO UPLOAD" id="home-upload">
        <table className="w-full border-collapse text-[15px]">
          <caption className="sr-only">What to upload for each team</caption>
          <tbody>
            {UPLOADS.map(([what, why, need]) => (
              <tr key={what}>
                <th scope="row" className={`${TD} text-left font-semibold`}>
                  {what}
                </th>
                <td className={TD}>{why}</td>
                <td className={TD}>
                  <Tag tone={need === "NEEDED" ? "stamp" : "muted"}>{need}</Tag>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="m-0 px-3.5 py-3 text-sm leading-normal text-sb-ink-2">PDF, photo, spreadsheet or pasted text. Files are read, then deleted. We never store them.</p>
      </HomeBox>
      <HomeBox title={`UPCOMING GAMES · ${upcomingCount}`} id="home-upcoming-new">
        <div className="px-4 py-[22px] text-center">
          <div className="font-sb-cond text-[19px] font-bold">{upcomingCount === 0 ? "No games yet" : "Your game is set up"}</div>
          <p className="mx-auto mt-1.5 mb-0 max-w-[320px] text-[15px] leading-normal text-sb-ink-2">
            {upcomingCount === 0 ? "Once both teams are in, create the game and your board is ready." : "Open it from the checklist when it's game day."}
          </p>
        </div>
      </HomeBox>
      <Link
        href="/setup/try"
        className="flex min-h-[52px] items-center justify-between border-2 border-dashed border-sb-ink px-4 text-base font-semibold text-sb-ink no-underline hover:bg-sb-paper-2"
      >
        <span>Practice on a sample board</span>
        <span aria-hidden="true">→</span>
      </Link>
      <Link href="/join" className="inline-flex min-h-11 items-center self-start text-[15px] font-medium text-sb-ink underline hover:text-sb-stamp">
        Joining a partner&apos;s booth? Enter their code
      </Link>
    </aside>
  );
}
