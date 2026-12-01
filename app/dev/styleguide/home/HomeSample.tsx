"use client";

import { useState } from "react";
import { Button, ButtonLink } from "@/components/ds/Button";
import { BottomBar, TopBar } from "@/components/ds/Chrome";
import { GlassAccent } from "@/components/ds/Glass";
import { Sparkline } from "@/components/ds/Signals";
import { Switch } from "@/components/ds/Switch";
import { LineTabs, NavTabs } from "@/components/ds/Tabs";
import { sampleGame, sampleMetrics, samplePeriods, sampleTabs, sampleUser, type SamplePeriod } from "../sample";

// Home, signed in, in the chosen direction (A, "Clear booth") with Jed's two
// changes: more digestible, and a shorter game panel. Fake data only.
export function HomeSample() {
  const [period, setPeriod] = useState<SamplePeriod>("1m");
  const [reminders, setReminders] = useState(true);

  return (
    <div className="bg-booth flex min-h-screen flex-col">
      <TopBar
        tabs={<NavTabs items={sampleTabs} current="Home" label="Main" />}
        actions={
          <>
            <ButtonLink href="/dev/styleguide/home#create">Create game</ButtonLink>
            <button type="button" aria-label="Your account" className="frosted-strong inline-flex size-12 items-center justify-center rounded-pill text-slate">
              {sampleUser.initials}
            </button>
          </>
        }
      />

      <main className="mx-auto w-full max-w-[1040px] flex-1 px-gutter pt-block pb-section">
        {/* The page's name comes first for screen readers; the game panel (an h2) is above the welcome. */}
        <h1 className="sr-only">Home</h1>
        <section aria-label="Your next game">
          <GlassAccent>
            <div className="px-10 py-7">
              <p className="text-slate">
                {sampleGame.when}. {sampleGame.sport}. {sampleGame.partner}.
              </p>
              <h2 className="mt-1 text-heading font-light">
                {sampleGame.home} <span className="text-slate">vs.</span> {sampleGame.away}
              </h2>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <Button variant="glass">Mic check</Button>
                <Button variant="glass">Test board</Button>
                <Button variant="glass">Invite</Button>
                <Button>Start game</Button>
                <Switch label="Reminder emails" checked={reminders} onChange={setReminders} className="ml-auto" />
              </div>
            </div>
          </GlassAccent>
        </section>

        <section className="mt-section text-center">
          <h2 className="text-hero font-light">Welcome back, {sampleUser.firstName}.</h2>
          <div className="mt-10 flex justify-center gap-3">
            <Button variant="glass">New team</Button>
            <Button variant="glass">New game</Button>
            <Button variant="glass">View games</Button>
          </div>
        </section>

        <section className="mt-section" aria-labelledby="activity">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <h2 id="activity" className="text-title">
              Your activity
            </h2>
            <LineTabs options={samplePeriods} value={period} onChange={setPeriod} label="Time period" />
          </div>
          <dl className="mt-block grid grid-cols-2 gap-x-12 gap-y-block md:grid-cols-4">
            {sampleMetrics.map((m) => (
              <div key={m.label} className="flex flex-col">
                <dt className="order-2 mt-1 text-slate">{m.label}</dt>
                <dd className="order-1 text-display font-light tabular-nums">{m.value}</dd>
                <dd className="order-3 mt-4" aria-hidden="true">
                  <Sparkline points={m.points} width={180} />
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </main>

      <BottomBar />
    </div>
  );
}
