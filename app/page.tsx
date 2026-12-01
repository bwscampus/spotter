import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SitePage } from "@/components/layout/Page";
import { HomeDemo } from "@/components/site/HomeDemo";
import { Hero } from "@/components/site/home/Hero";
import { HowSteps } from "@/components/site/home/HowSteps";
import { Pronunciations, Storylines } from "@/components/site/home/NamesAndStories";
import { Faq, FounderNote, WhatYouNeed } from "@/components/site/home/NeedNoteFaq";
import { TaleOfTheTape } from "@/components/site/home/TaleOfTheTape";
import { TemplatePicker } from "@/components/site/home/TemplatePicker";
import { ClosingPanel, SiteColumn } from "@/components/site/parts";
import { RiseOnScroll } from "@/components/site/RiseOnScroll";
import { getViewerId } from "@/lib/auth/viewer";
import { HOME_PATH } from "@/lib/ui/nav";
import { HEADLINE, SITE_NAME } from "@/lib/ui/site";

export const metadata: Metadata = {
  title: { absolute: `${SITE_NAME}: ${HEADLINE}` },
};

// The space between the page's sections: more on a wide screen.
const GAP = "pt-[clamp(80px,9vw,128px)]";

/** The public home page (design: W-Home). A signed-in visitor goes straight to their own Home. */
export default async function Landing() {
  if ((await getViewerId()) !== null) redirect(HOME_PATH);

  return (
    <SitePage active="home" stickyHeader>
      <RiseOnScroll />
      <SiteColumn>
        <section className="pt-[clamp(40px,5vw,72px)]">
          <Hero />
          <HomeDemo />
          <p className="mt-2.5 mb-0 font-sb-mono text-[13px] leading-normal text-sb-ink-3">
            The real live board: both teams, offense on top. Say a name and his box opens on the spot, with his storyline highlighted. Boxes never slide or
            fade. On a phone, scroll the board sideways; it&apos;s built for a laptop.
          </p>
        </section>
        <section id="how" className={GAP}>
          <TaleOfTheTape />
          <HowSteps />
        </section>
        <section className={GAP}>
          <Pronunciations />
        </section>
        <section className={GAP}>
          <Storylines />
        </section>
        <section id="templates" className={GAP}>
          <TemplatePicker />
        </section>
        <section id="need" className={GAP}>
          <WhatYouNeed />
        </section>
        <section className={GAP}>
          <FounderNote />
        </section>
        <section id="faq" className={`${GAP} scroll-mt-20`}>
          <Faq />
        </section>
        <section id="get" className={`${GAP} pb-[clamp(56px,6vw,88px)]`}>
          <ClosingPanel title="Your next game already has a roster." line="Turn it into a board tonight." from="landing" />
        </section>
      </SiteColumn>
    </SitePage>
  );
}
