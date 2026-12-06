"use client";

import { InvitePanel, type InviteOpen, type InvitePartner, type InviteView } from "@/components/booth/InvitePanel";
import { ButtonLink } from "@/components/ds/Button";
import { BottomBar, TopBar } from "@/components/ds/Chrome";
import { ProfileButton } from "@/components/ds/ProfileButton";
import { NavTabs } from "@/components/ds/Tabs";
import { inviteEmail } from "@/lib/email/inviteEmail";
import { sampleTabs, sampleUser } from "../sample";

// The Invite page with a made-up game: nothing is read, sent or saved.
// ?state= new (default, no one yet), email (Email it open, address typed),
// sent, joined (one partner), remove (Remove asked), renew (Make a new link
// asked), full (both seats taken), ended (the game is over).

const STATES = ["new", "email", "sent", "joined", "remove", "renew", "full", "ended"] as const;
type InviteState = (typeof STATES)[number];

const game = { home: "Ashford Glen", away: "Kettle Creek", neutral: false, startsAt: new Date("2026-12-12T03:00:00Z"), timeZone: "America/Los_Angeles" };
const link = "https://test.thestatcast.com/join/7Hq2mVx9KcTn4bWp";
const sam: InvitePartner = { id: "p1", name: "Sam Ortiz", joined: "Joined Thursday at 4:12 PM" };
const jordan: InvitePartner = { id: "p2", name: "Jordan Pike", joined: "Joined today at 9:40 AM" };

function view(state: InviteState): InviteView {
  const partners = state === "full" ? [sam, jordan] : ["joined", "remove", "ended"].includes(state) ? [sam] : [];
  return {
    matchup: "Kettle Creek Comets at Ashford Glen Falcons",
    when: "Friday, December 11, 7:00 PM",
    link,
    partners,
    seats: 2,
    ended: state === "ended",
  };
}

function opened(state: InviteState): InviteOpen {
  if (state === "email") return { email: "sam.ortiz@example.com" };
  if (state === "sent") return { sent: "sam.ortiz@example.com" };
  if (state === "remove") return { removing: sam.id };
  if (state === "renew") return { newLink: true };
  return {};
}

const wait = <T,>(value: T) => new Promise<T>((done) => setTimeout(() => done(value), 500));

export function InviteDemo({ state: asked }: { state: string | null }) {
  const picked = asked as InviteState | null;
  const state = picked && STATES.includes(picked) ? picked : "new";
  return (
    <div className="bg-booth flex min-h-screen flex-col">
      <TopBar
        tabs={<NavTabs items={sampleTabs} current="Games" label="Main" />}
        actions={
          <>
            <ButtonLink href="/dev/styleguide/create-game">Create game</ButtonLink>
            <ProfileButton initials={sampleUser.initials} />
          </>
        }
      />
      <InvitePanel
        key={state}
        view={view(state)}
        openAtStart={opened(state)}
        actions={{
          email: inviteEmail({ host: "Dana Reyes", game }, link, true),
          send: () => wait({ ok: true }),
          remove: () => wait(true),
          copied: () => {},
          newLink: () => {
            const next = "https://test.thestatcast.com/join/Rm4tZp8sLw2nQe6YbK3vXa9sQd2fHn7c";
            const email = inviteEmail({ host: "Dana Reyes", game }, next, true);
            return wait({ link: next, email: { subject: email.subject, html: email.html } });
          },
        }}
      />
      <BottomBar />
    </div>
  );
}
