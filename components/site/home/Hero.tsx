import { CtaPair, SiteBand } from "../parts";

const SHEET: ReadonlyArray<[string, string]> = [
  ["FOR", "PA, TV and radio. Play-by-play and color."],
  ["SPORTS", "Football, basketball, ice hockey, volleyball, baseball"],
  ["YOU NEED", "A laptop with Chrome or Edge"],
  ["AUDIO", "Never stored"],
  ["COST", "Free while we launch."],
];

/** The top of the home page: what it is, the two buttons, and the facts as a filled-in sheet. */
export function Hero() {
  return (
    <div className="flex flex-wrap items-start gap-x-[clamp(32px,5vw,72px)] gap-y-8">
      <div className="min-w-0 flex-[1.5_1_520px]">
        <h1 className="m-0 font-sb-cond text-[clamp(46px,5.4vw,80px)] leading-[.98] font-bold tracking-[-.01em]">Say the name. The stats are already up.</h1>
        <p className="mt-[22px] mb-0 max-w-[600px] text-[19px] leading-[1.55] text-sb-ink-2">
          Upload rosters and stats, and get a full spotting board with storylines. While you call the game, every player you name comes up on screen,
          pronunciation first.
        </p>
        <div className="mt-7">
          <CtaPair from="landing" />
        </div>
        <p className="mt-3.5 mb-0 font-sb-mono text-[13px] leading-normal font-medium text-sb-ink-3">
          FREE WHILE WE LAUNCH · SIGN UP WITH GOOGLE · CHROME OR EDGE ON A LAPTOP
        </p>
      </div>
      <dl className="mt-1.5 mb-0 min-w-0 flex-[1_1_340px] border-2 border-sb-ink bg-sb-paper-2">
        <SiteBand left="THE SHEET" right={<span className="font-sb-mono text-xs font-medium tracking-normal">FILL IN BELOW</span>} />
        {SHEET.map(([label, value], index) => (
          <div key={label} className={`grid grid-cols-[96px_1fr] gap-3 px-3.5 py-3 ${index < SHEET.length - 1 ? "border-b border-sb-ink" : ""}`}>
            <dt className="font-sb-mono text-xs leading-[1.6] font-semibold">{label}</dt>
            <dd className="m-0 text-[15px] leading-normal">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
