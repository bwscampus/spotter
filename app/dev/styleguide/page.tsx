import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Tile } from "@/components/ds/Boxes";
import { Working } from "@/components/ds/Working";
import { Button, ButtonLink } from "@/components/ds/Button";
import { BottomBar, TopBar } from "@/components/ds/Chrome";
import { GlassAccent, GlassPanel } from "@/components/ds/Glass";
import { GoogleMark } from "@/components/ds/GoogleMark";
import { LineInput, LineSelect, SearchLine } from "@/components/ds/LineInput";
import { Sparkline } from "@/components/ds/Signals";
import { StaleWarning } from "@/components/ds/StaleWarning";
import { NavTabs } from "@/components/ds/Tabs";
import { colorTokens, contrast, onAzure, radii, spacing, typeScale } from "@/lib/design/tokens";
import { transitions } from "@/lib/motion/presets";
import { AccountDemo, ModeSwitch, MotionDemo, PeriodDemo, PillDemo, RowsDemo, SwitchDemo, UploadDemo } from "./Demos";
import { sampleTabs } from "./sample";
import { StadiumMark } from "@/components/ds/StadiumMark";

// Spelled out, because Tailwind only writes CSS for class names it can read in the source.
const typeClass: Record<(typeof typeScale)[number]["token"], string> = {
  hero: "text-hero font-light",
  display: "text-display font-light",
  heading: "text-heading font-light",
  title: "text-title",
  lead: "text-lead",
  body: "text-body",
};

export const metadata: Metadata = { title: "Styleguide: StatCast" };

// Every token and component of the design system, in one place. Local and testrun2
// only (proxy.ts answers 404 on production). Fake data only.

function Section({ id, title, children, note }: { id: string; title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="mt-section">
      <h2 id={`${id}-title`} className="text-heading font-light">
        {title}
      </h2>
      {note ? <p className="mt-2 max-w-[68ch] text-slate">{note}</p> : null}
      <div className="mt-10">{children}</div>
    </section>
  );
}

function Swatch({ name, label, use, light, night, fillOnly }: (typeof colorTokens)[number]) {
  const page = colorTokens[0];
  const note = fillOnly
    ? "Fill only"
    : name.startsWith("azure")
      ? `White text on it: ${contrast(onAzure, light).toFixed(1)}:1`
      : name === "page" || name === "surface"
        ? null
        : `On the page: ${contrast(light, page.light).toFixed(1)}:1, Night ${contrast(night, page.night).toFixed(1)}:1`;
  return (
    <li className="flex flex-col gap-2">
      <span className="mb-1 block h-20 rounded-tile border border-rule" style={{ background: `var(--sc-${name})` }} aria-hidden="true" />
      <span className="text-ink">{label}</span>
      <span className="text-slate">{use}</span>
      <span className="text-slate tabular-nums">
        {light.toUpperCase()}, Night {night.toUpperCase()}
      </span>
      {note ? <span className="text-slate">{note}</span> : null}
    </li>
  );
}

export default function StyleguidePage() {
  return (
    <div className="bg-booth flex min-h-screen flex-col">
      <TopBar
        tabs={<NavTabs items={[{ label: "Styleguide", href: "/dev/styleguide" }]} current="Styleguide" label="Styleguide" />}
        actions={<ButtonLink href="/dev/styleguide/home">Sample Home</ButtonLink>}
      />

      <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-block pb-block">
        <h1 className="text-hero font-light">Styleguide</h1>
        <p className="mt-4 max-w-[60ch] text-lead text-slate">
          Clear booth: Booth · Azure colours, Albert Sans, room to breathe, and glass. Every screen is built from what is on this page.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-6">
          <span className="text-slate">Mode</span>
          <ModeSwitch />
        </div>

        <Section id="colours" title="Colours" note="Both modes keep dark text on a light page. Night booth is dimmer and warmer for a dark press box.">
          <ul className="grid grid-cols-2 gap-x-8 gap-y-12 md:grid-cols-3 lg:grid-cols-5">
            {colorTokens.map((t) => (
              <Swatch key={t.name} {...t} />
            ))}
          </ul>
        </Section>

        <Section id="type" title="Type" note="Albert Sans, light for large sizes, regular for reading, medium for buttons. Nothing is smaller than 18px.">
          <ul className="flex flex-col gap-8">
            {typeScale.map((t) => (
              <li key={t.token} className="grid gap-2 border-b border-rule/70 pb-6 md:grid-cols-[200px_1fr] md:gap-8">
                <span className="text-slate">
                  {t.token}, {t.px}px
                  <br />
                  {t.use}
                </span>
                <span className={typeClass[t.token]}>Harbor Point Mariners vs. Linden Grove Lions</span>
              </li>
            ))}
          </ul>
        </Section>

        <Section id="space" title="Space and corners" note="Generous on purpose: nobody should ever feel crowded.">
          <ul className="flex flex-col gap-6">
            {spacing.map((s) => (
              <li key={s.token} className="flex items-center gap-6">
                <span className="w-[200px] shrink-0 text-slate">
                  {s.token}, {s.px}px
                </span>
                <span className="block h-4 rounded-pill bg-azure-300" style={{ width: s.px * 2 }} aria-hidden="true" />
                <span className="text-slate">{s.use}</span>
              </li>
            ))}
          </ul>
          <ul className="mt-block flex flex-wrap gap-10">
            {radii.map((r) => (
              <li key={r.token} className="flex items-center gap-4">
                <span className="block size-16 border-2 border-azure" style={{ borderRadius: r.value }} aria-hidden="true" />
                <span className="text-slate">
                  {r.token}, {r.value}
                  <br />
                  {r.use}
                </span>
              </li>
            ))}
          </ul>
        </Section>

        <Section
          id="glass"
          title="Glass"
          note="Frosted glass (a CSS backdrop blur) for bars, panels and secondary buttons, everywhere. Real liquid glass only for a few hero accents, in Chrome and Edge; Safari and Firefox get the frosted panel. Never on the live board."
        >
          <div className="grid gap-8 md:grid-cols-2">
            <GlassPanel className="px-8 py-7">
              <p className="text-title">Frosted panel</p>
              <p className="mt-2 text-slate">The frosted utility: blur, a soft white fill and a light edge.</p>
            </GlassPanel>
            <GlassAccent>
              <div className="px-8 py-7">
                <p className="text-title">Liquid glass accent</p>
                <p className="mt-2 text-slate">Bends the light behind it in Chrome and Edge.</p>
              </div>
            </GlassAccent>
          </div>
        </Section>

        <Section
          id="motion"
          title="Motion"
          note={`Small transitions that answer something the person did: ${transitions.quick.duration * 1000} to ${transitions.gentle.duration * 1000} ms, one easing curve, off with reduced motion. Never on the live board.`}
        >
          <MotionDemo />
        </Section>

        <Section id="buttons" title="Buttons" note="One filled button per area, for the action that matters. Glass for the others, text for the least.">
          <div className="flex flex-wrap items-center gap-4">
            <Button>Start game</Button>
            <Button variant="glass">Test board</Button>
            <Button variant="quiet">Not now</Button>
            <Button disabled>Unavailable</Button>
            <Button>
              <span className="inline-flex size-7 items-center justify-center rounded-pill bg-white">
                <GoogleMark className="size-4!" />
              </span>
              Continue with Google
            </Button>
          </div>
        </Section>

        <Section
          id="waiting"
          title="Waiting"
          note="Only a wait that's taking a while shows anything (Jed, Dec 1): a quick click changes nothing. Past 0.6 seconds a busy button shows a slow ring; a long job shows a moving line after a second, and after 8 seconds a line saying it's still going."
        >
          <div className="grid gap-10">
            <div className="flex flex-wrap items-center gap-4">
              <Button working>Continue</Button>
              <Button variant="glass" working>
                Send me a sign-in link
              </Button>
              <Button variant="quiet" working>
                Not now
              </Button>
            </div>
            <Working
              label="Reading your roster"
              hint="This may take a few moments."
              still={[[4000, "Still working. This can take up to a minute, so keep this page open."]]}
            />
          </div>
        </Section>

        <Section id="inputs" title="Inputs and search" note="Lines, not boxes. The line turns deep azure on focus.">
          <div className="grid max-w-[720px] gap-10">
            <LineInput label="Your name" placeholder="Dana Ruiz" />
            <LineInput label="Pronunciation" defaultValue="Tor-RES" hint="How the name sounds when you say it." />
            <LineInput label="Tip-off time" defaultValue="25:00" error="Enter a time like 7:00 PM." />
            <SearchLine label="Search teams" placeholder="Search teams" />
            <LineSelect
              label="About"
              defaultValue="falcons"
              options={[
                { value: "falcons", label: "Falcons" },
                { value: "both", label: "Both teams" },
              ]}
            />
          </div>
        </Section>

        <Section id="pills" title="Choice pills" note="Tap on and off to pick several. Dotted and a little see-through for things that are coming soon.">
          <PillDemo />
        </Section>

        <Section id="controls" title="Switches and tabs">
          <div className="flex flex-col gap-8">
            <SwitchDemo />
            <NavTabs items={sampleTabs} current="Home" label="Example navigation" />
            <AccountDemo />
            <PeriodDemo />
          </div>
        </Section>

        <Section
          id="rows"
          title="Rows"
          note="Lists are rows with a thin line between them. Headings sort; a row's own action is an icon; a click edits a cell in place, with undo and redo."
        >
          <RowsDemo />
        </Section>

        <Section id="boxes" title="The only boxes" note="Tiles and the upload row. Everything else is open space and lines.">
          <div className="grid gap-8">
            <Tile className="max-w-[420px]">
              <p className="text-display font-light tabular-nums">23</p>
              <p className="text-title">Marcus Tobin</p>
              <p className="text-slate">Guard, junior. 14.2 points a game.</p>
            </Tile>
            <UploadDemo />
          </div>
        </Section>

        <Section
          id="icons"
          title="Our own icons"
          note="Lucide has no stadium, so it's drawn here in Lucide's style. Create Game's neutral site button uses it."
        >
          <div className="flex items-center gap-4 text-ink">
            <StadiumMark className="size-6" />
            <span className="text-slate">StadiumMark</span>
          </div>
        </Section>

        <Section id="signals" title="Graphs and warnings">
          <div className="flex flex-wrap items-center gap-12">
            <div>
              <p className="text-slate">Tiles shown, last month</p>
              <p className="text-display font-light tabular-nums">312</p>
              <Sparkline points={[0, 18, 40, 95, 130, 190, 240, 312]} className="mt-3" />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-ink">Harbor Point roster</span>
              <StaleWarning days={12} />
            </div>
          </div>
        </Section>
      </main>

      <BottomBar />
    </div>
  );
}
