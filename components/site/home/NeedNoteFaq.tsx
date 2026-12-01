import { APP_NAME } from "@/lib/brand";
import { Kicker, SiteBand } from "../parts";

const NEEDS: ReadonlyArray<[string, string]> = [
  ["A laptop", "The board is built for a laptop screen in the booth."],
  ["Chrome or Edge", "It runs in a normal browser tab. Nothing to download."],
  ["Internet", "Press box wifi or a phone hotspot both work."],
  ["A mic", "The laptop's built-in mic works. A headset works too."],
];

/** "What you need · nothing to install": four things, and the full screen tip. */
export function WhatYouNeed() {
  return (
    <div data-rise="">
      <SiteBand left="WHAT YOU NEED" right="NOTHING TO INSTALL" />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(220px,100%),1fr))] border-2 border-t-0 border-sb-ink bg-sb-paper-2">
        {NEEDS.map(([title, body], index) => (
          <div key={title} className="border-r border-b border-sb-ink px-[22px] py-5 last:border-r-0">
            <div className="font-sb-mono text-[13px] font-semibold text-sb-stamp">{index + 1}</div>
            <h3 className="mt-1.5 mb-0 font-sb-cond text-[22px] font-bold">{title}</h3>
            <p className="mt-1.5 mb-0 text-base leading-normal text-sb-ink-2">{body}</p>
          </div>
        ))}
      </div>
      <p className="mt-3 mb-0 font-sb-mono text-sm leading-normal font-medium text-sb-ink-2">
        On game night, press Full screen. It hides your tabs and address bar so the board gets the whole screen.
      </p>
    </div>
  );
}

/**
 * "A note from the booth". The note is the founder's own words about himself,
 * so until Jed writes or confirms them it says so plainly instead of inventing
 * a story for him.
 */
export function FounderNote() {
  return (
    <div data-rise="" className="mx-auto max-w-[820px] border border-sb-ink bg-sb-paper-2 p-[clamp(28px,4vw,48px)] shadow-sb-hard">
      <Kicker>A NOTE FROM THE BOOTH</Kicker>
      <h2 className="mt-2.5 mb-0 font-sb-cond text-[clamp(28px,3vw,38px)] leading-[1.08] font-bold">Built by a working high school announcer.</h2>
      <div className="mt-[18px] text-lg leading-[1.7]">
        <p className="m-0">[PLACEHOLDER: the founder&apos;s note, in his own words: where he calls games, how he built his board by hand, and how long it took.]</p>
        <p className="mt-3.5 mb-0">The default templates are the layouts he uses on game night.</p>
      </div>
      <p className="mt-[22px] mb-0 font-sb-mono text-[15px] font-medium">[PLACEHOLDER: name] · founder, play-by-play and PA</p>
    </div>
  );
}

// One "What do I need?" answer. The design had two that disagreed (one named Safari).
const QUESTIONS: ReadonlyArray<[string, string]> = [
  ["Does it record me?", "No. Audio is never stored. It's only streamed for speech recognition while the board is listening."],
  ["What do I need?", "A laptop with Chrome or Edge, internet and a mic. The built-in one works. Nothing to install."],
  ["Where do pronunciations come from?", `Your roster or you. Blanks get flagged. ${APP_NAME} never makes one up.`],
  ["What does it cost?", "Free while we launch."],
];

/** The questions, at /#faq. */
export function Faq() {
  return (
    <div data-rise="">
      <SiteBand left={<h2 className="m-0 text-[15px] leading-none font-bold">QUESTIONS</h2>} right={QUESTIONS.length} />
      <div className="grid grid-cols-1 border-2 border-t-0 border-sb-ink bg-sb-paper-2 min-[820px]:grid-cols-2">
        {QUESTIONS.map(([question, answer]) => (
          <div key={question} className="border-b border-sb-ink px-[22px] py-5 last:border-b-0 min-[820px]:odd:border-r min-[820px]:[&:nth-last-child(2)]:border-b-0">
            <h3 className="m-0 font-sb-cond text-[19px] font-bold">{question}</h3>
            <p className="mt-1.5 mb-0 text-base leading-[1.55] text-sb-ink-2">{answer}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
