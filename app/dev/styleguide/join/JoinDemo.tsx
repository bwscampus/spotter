"use client";

import { SignInForm } from "@/components/auth/SignInForm";
import { JoinPanel, joinIntro, type JoinClosed, type JoinInvite } from "@/components/booth/JoinPanel";
import { TopBar } from "@/components/ds/Chrome";
import { ProfileButton } from "@/components/ds/ProfileButton";
import { NavTabs } from "@/components/ds/Tabs";
import { PageFrame } from "@/components/shell/PageFrame";
import { sampleTabs } from "../sample";

// The Join page with a made-up game: nothing is read, joined or saved.
// ?state= signed-out (default), signed-in, phone (signed out on a phone), phone-in (signed in on a phone),
// no-name (the host gave no name), full, ended, removed, bad (an old or
// mistyped link).

const STATES = ["signed-out", "signed-in", "phone", "phone-in", "no-name", "full", "ended", "removed", "bad"] as const;
type JoinState = (typeof STATES)[number];
const CLOSED: readonly string[] = ["full", "ended", "removed", "bad"];

const invite = (host: string): JoinInvite => ({ host, matchup: "Kettle Creek Comets at Ashford Glen Falcons", when: "Friday, December 11, 7:00 PM" });
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

export function JoinDemo({ state: asked }: { state: string | null }) {
  const picked = asked as JoinState | null;
  const state = picked && STATES.includes(picked) ? picked : "signed-out";
  const signedIn = state === "signed-in" || state === "phone-in";
  return (
    <PageFrame
      header={
        signedIn ? (
          <TopBar tabs={<NavTabs items={sampleTabs} current="Games" label="Main" />} actions={<ProfileButton initials="SO" />} />
        ) : undefined
      }
    >
      <JoinPanel
        key={state}
        invite={state === "bad" ? null : invite(state === "no-name" ? "Your booth partner" : "Dana Reyes")}
        closed={CLOSED.includes(state) ? (state as JoinClosed) : null}
        home="/dev/styleguide/home"
        as={
          signedIn
            ? {
                signedIn: true,
                name: "Sam Ortiz",
                phone: state === "phone-in",
                join: async () => {
                  await wait(600);
                  return { ok: true };
                },
                signOut: () => {},
              }
            : {
                signedIn: false,
                form: (
                  <SignInForm
                    variant={state === "phone" ? "phone" : "laptop"}
                    intro={joinIntro(state === "phone" ? "phone" : "laptop")}
                    actions={{
                      google: async () => {
                        await wait(400);
                        return { ok: false };
                      },
                      sendLink: async () => {
                        await wait(500);
                        return { ok: true };
                      },
                    }}
                  />
                ),
              }
        }
      />
    </PageFrame>
  );
}
