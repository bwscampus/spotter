import { ABARA, CASTELLANO, OKONKWO, type SamplePlayer } from "@/lib/site/samples";
import { SectionTitle } from "../parts";
import { StaticBox } from "../StaticBox";

const NAMES: ReadonlyArray<[SamplePlayer, string]> = [
  [OKONKWO, "from the HP roster"],
  [CASTELLANO, "added by you, after asking coach"],
  [ABARA, "from the VR roster"],
];

/** "Never butcher a name again": three boxes, and where each pronunciation came from. */
export function Pronunciations() {
  return (
    <div data-rise="" className="flex flex-wrap items-center gap-x-[clamp(40px,6vw,96px)] gap-y-10">
      <div className="min-w-0 flex-[1_1_340px]">
        <SectionTitle>Never butcher a name again.</SectionTitle>
        <p className="mt-4 mb-0 text-lg leading-[1.6] text-sb-ink-2">
          Pronunciation is the biggest thing on every tile, stressed syllable in caps. It comes from the roster or from you, never from a guess.
        </p>
      </div>
      <div className="flex min-w-0 flex-[1.2_1_min(460px,100%)] flex-col gap-3.5">
        {NAMES.map(([player, source]) => (
          <div key={player.no} className="flex items-center gap-4">
            <div className="min-w-0 flex-1">
              <StaticBox player={player} size={26} />
            </div>
            <span className="w-[120px] flex-none font-sb-mono text-[13px] leading-[1.35] font-medium text-sb-stamp">{source}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// A source names the team and the day of the upload, never a file: file names are not kept (Jed, Nov 30).
const STORIES: ReadonlyArray<{ tag: string; lit?: boolean; source: string; text: string }> = [
  { tag: "#22 VR", lit: true, source: "Valley Ridge stats, Nov 29", text: "Castellano needs 57 yards to reach 1,000 for the season. He has four 100-yard games." },
  { tag: "#11 HP", source: "Harbor Prep stats, Nov 29", text: "Okonkwo has 8.5 sacks, 1.5 shy of the Harbor Prep single-season record of 10." },
  { tag: "#7 VR", source: "Valley Ridge stats, Nov 29", text: "Whitford has thrown a touchdown pass in 9 straight games." },
  { tag: "SERIES", source: "Your note", text: "Harbor Prep has won the last three meetings, all by a touchdown or less." },
];

/** "Storylines, not just stats": four sample storylines, each with its source. */
export function Storylines() {
  return (
    <div data-rise="">
      <SectionTitle>Storylines, not just stats.</SectionTitle>
      <p className="mt-3.5 mb-0 max-w-[640px] text-lg leading-[1.6] text-sb-ink-2">
        Written up as sentences you can say on air, each with its source. They sit beside the board, and the one for the player you just named lights up.
      </p>
      <div className="mt-7 grid grid-cols-[repeat(auto-fit,minmax(min(360px,100%),1fr))] gap-x-8 border-t-2 border-sb-ink">
        {STORIES.map((story) => (
          <div key={story.tag} className="border-b border-sb-ink py-4">
            <div className="flex justify-between gap-3 font-sb-mono text-xs font-semibold">
              <span className={story.lit ? "bg-sb-stamp px-1.5 py-0.5 text-white" : "border border-sb-ink px-1.5 py-px"}>{story.tag}</span>
              <span className="text-sb-ink-3">{story.source}</span>
            </div>
            <p className={`mt-2 mb-0 text-[19px] leading-[1.4] ${story.lit ? "font-semibold" : ""}`}>{story.text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
