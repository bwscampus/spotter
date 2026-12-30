"use client";

import { useState, type ReactNode } from "react";
import type { SignInIntro, SignInVariant } from "@/components/auth/SignInForm";
import { Button, ButtonLink } from "@/components/ds/Button";
import { MotionRoot } from "@/components/ds/MotionRoot";
import { inSentence, whose } from "@/lib/booth/names";
import { whyNotSaved } from "@/lib/whyNotSaved";

// =============================================================================
// The page a booth partner's link opens (SPEC, Booth Partner Invite; Jed,
// Dec 6). The invite itself leads: who asked, which game, when. Signed out,
// the same sign-in as everywhere else sits beside it and comes back here;
// signed in, one button joins. A link that no longer works says why, in the
// host's name, and what to do. The page hands it the invite and the actions,
// so the styleguide draws the same screen with made-up names.
// =============================================================================

export interface JoinInvite {
  /** The host's profile name, or "Your booth partner". */
  host: string;
  /** "Kettle Creek Comets at Ashford Glen Falcons". */
  matchup: string;
  /** "Friday, December 11, 7:00 PM". */
  when: string;
}

/** Why the link can't be used, or null when it can. */
export type JoinClosed = "full" | "ended" | "removed" | "unready" | "bad";

export type JoinAs =
  /** The sign-in beside the invite (SignIn, or the styleguide's SignInForm), with joinIntro's heading. */
  | { signedIn: false; form: ReactNode }
  /** phone: the board needs a laptop, so a phone gets no Join, only where to open the link. */
  | { signedIn: true; name: string; phone?: boolean; join: () => Promise<{ ok: boolean }>; signOut: () => void };

const closedWords = (host: string): Record<JoinClosed, { heading: string; lead: string }> => ({
  full: { heading: "This game is full", lead: `Two partners have already joined. If you should be one of them, ask ${inSentence(host)} to make room.` },
  ended: { heading: "This game is over", lead: `${host} ended the game, so the link no longer works.` },
  removed: { heading: "You were removed from this game", lead: `${host} removed you, so the link no longer lets you in.` },
  unready: { heading: "This game isn't ready yet", lead: `It needs its second team. Ask ${inSentence(host)} to pick one, then open this link again.` },
  bad: { heading: "This link doesn't work", lead: "It may have been replaced by a new one. Ask whoever sent it for the new link." },
});

export function JoinPanel({ invite, closed, as, home }: { invite: JoinInvite | null; closed: JoinClosed | null; as: JoinAs; home: string }) {
  if (closed || !invite) {
    const words = closedWords(invite?.host ?? "The announcer")[closed ?? "bad"];
    return (
      <MotionRoot>
        <main className="mx-auto flex w-full max-w-[560px] flex-1 flex-col justify-center px-gutter py-section">
          <h1 className="text-heading font-light">{words.heading}</h1>
          {invite ? <p className="mt-4 text-lead">{invite.matchup}</p> : null}
          <p className="mt-3 text-lead text-slate">{words.lead}</p>
          <ButtonLink href={home} variant="glass" className="mt-10 self-start">
            Go to StatCast
          </ButtonLink>
        </main>
      </MotionRoot>
    );
  }

  return (
    <MotionRoot>
      <main className="mx-auto grid w-full max-w-[1120px] flex-1 items-center gap-x-20 gap-y-section px-gutter py-section lg:grid-cols-[minmax(0,1.2fr)_minmax(0,440px)]">
        <section aria-labelledby="join-game">
          <p className="text-lead text-slate">{invite.host} invited you to call</p>
          <h1 id="join-game" className="mt-2 text-hero font-light text-balance">
            {invite.matchup}
          </h1>
          <p className="mt-3 text-lead">{invite.when}</p>
          <p className="mt-8 max-w-[34rem] text-lead text-slate">
            With your own board and your own mic. Say a player&rsquo;s name and their tile opens, on your board and on {whose(invite.host)}. Free.
          </p>
          <p className="mt-4 max-w-[34rem] text-slate">Open this link on your laptop, in Chrome or Edge.</p>
        </section>
        {as.signedIn ? <JoinButton as={as} /> : as.form}
      </main>
    </MotionRoot>
  );
}

/** The sign-in's heading on the Join page: a laptop joins here; a phone is sent on to the laptop. */
export function joinIntro(variant: SignInVariant | undefined): SignInIntro {
  return variant === "phone"
    ? { heading: "Sign in on your laptop", lead: "Your board needs a laptop. Sign up here and we’ll email you a link that opens this game on it." }
    : { heading: "Sign in to join", lead: "Or make an account, in one step." };
}

function JoinButton({ as }: { as: Extract<JoinAs, { signedIn: true }> }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <div className="w-full max-w-[440px]">
      {as.phone ? (
        <>
          <h2 className="text-heading font-light">Join on your laptop</h2>
          <p className="mt-3 text-lead text-slate">Your board needs a laptop. Open this link there, in Chrome or Edge, and join from it.</p>
        </>
      ) : (
        <>
          <h2 className="text-heading font-light">Ready when you are</h2>
          <p className="mt-3 text-lead text-slate">Your board opens with both teams. You can open it any time before the game.</p>
          <Button
            className="mt-10 w-full"
            working={busy}
            onClick={async () => {
              setBusy(true);
              setProblem(null);
              const result = await as.join().catch(() => ({ ok: false }));
              if (!result.ok) {
                setProblem(await whyNotSaved("That didn't work. Try again in a moment."));
                setBusy(false);
              }
            }}
          >
            Join the game
          </Button>
          <p className="mt-3 min-h-[1.6em] text-danger" role="alert">
            {problem ?? ""}
          </p>
        </>
      )}
      <p className="mt-6 text-slate">
        Signed in as {as.name}.{" "}
        <button type="button" onClick={as.signOut} className="text-ink underline underline-offset-4 hover:text-azure">
          Not you?
        </button>
      </p>
    </div>
  );
}
