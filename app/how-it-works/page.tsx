import type { Metadata } from "next";
import { SitePage } from "@/components/layout/Page";
import { HowItWorksSteps } from "@/components/site/HowItWorks";
import { CtaPair, Kicker, SiteColumn } from "@/components/site/parts";
import { RiseOnScroll } from "@/components/site/RiseOnScroll";
import { getViewerId } from "@/lib/auth/viewer";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: "How it works",
  description: `The five steps from a roster PDF to a post-game recap in ${APP_NAME}.`,
};

/** /how-it-works (design: W-How). */
export default async function HowItWorksPage() {
  return (
    <SitePage active="how" stickyHeader signedIn={(await getViewerId()) !== null}>
      <RiseOnScroll />
      <SiteColumn>
        <section className="flex flex-wrap items-end gap-x-[clamp(32px,5vw,72px)] gap-y-6 border-b-[3px] border-sb-ink pt-[clamp(40px,5vw,72px)] pb-[clamp(32px,4vw,48px)]">
          <div className="min-w-0 flex-[1.5_1_min(480px,100%)]">
            <Kicker>HOW IT WORKS</Kicker>
            <h1 className="mt-2.5 mb-0 font-sb-cond text-[clamp(42px,5vw,72px)] leading-[.98] font-bold">From Thursday&apos;s roster PDF to the post-game recap.</h1>
          </div>
          <div className="min-w-0 flex-[1_1_320px]">
            <p className="m-0 text-lg leading-[1.55] text-sb-ink-2">
              Five steps. The first two happen before the game, once per team. After that, every game against them starts ready.
            </p>
            <div className="mt-5">
              <CtaPair from="how" />
            </div>
          </div>
        </section>
        <HowItWorksSteps />
        <section
          data-rise=""
          className="mt-[clamp(24px,4vw,48px)] mb-[clamp(56px,6vw,88px)] flex flex-wrap items-end justify-between gap-x-10 gap-y-5 bg-sb-ink p-[clamp(28px,5vw,56px)] text-sb-paper"
        >
          <div className="min-w-0 flex-[1_1_420px]">
            <h2 className="m-0 font-sb-cond text-[clamp(32px,4vw,52px)] leading-none font-bold">Set up your next game tonight.</h2>
            <p className="mt-2.5 mb-0 text-lg leading-normal">Free while we launch. Sign up with Google.</p>
          </div>
          <CtaPair from="how" onInk stacked />
        </section>
      </SiteColumn>
    </SitePage>
  );
}
