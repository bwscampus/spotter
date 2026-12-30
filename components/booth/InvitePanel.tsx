"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ds/Button";
import { LineInput } from "@/components/ds/LineInput";
import { MotionRoot } from "@/components/ds/MotionRoot";
import { EmailPreview } from "@/components/email/EmailPreview";
import { inSentence, keepLabel } from "@/lib/booth/names";
import { cleanEmail, EMAIL_ERROR, looksLikeEmail } from "@/lib/email/address";
import { presets } from "@/lib/motion/presets";
import { whyNotSaved } from "@/lib/whyNotSaved";

// =============================================================================
// The Invite page (SPEC, Booth Partner Invite; Jed, Dec 6): one link for the
// game, copied to text or emailed from StatCast after the announcer sees the
// exact email (never from their contacts); who joined, with Remove; and
// "Make a new link". Up to 2 partners, until the game ends. The page hands it
// data and what each action does, so the styleguide draws the same screen
// with made-up names.
// =============================================================================

export interface InvitePartner {
  id: string;
  name: string;
  /** "Joined Thursday at 4:12 PM". */
  joined: string;
}

export interface InviteView {
  /** "Kettle Creek Comets at Ashford Glen Falcons". */
  matchup: string;
  /** "Friday, December 11, 7:00 PM". */
  when: string;
  /** The game's join link, as the partner opens it. */
  link: string;
  partners: InvitePartner[];
  seats: number;
  /** The host ended the game: the link no longer works. */
  ended: boolean;
}

export interface InviteActions {
  /** The exact email the partner gets, for the preview. */
  email: { subject: string; html: string };
  send: (address: string) => Promise<{ ok: boolean; tooMany?: boolean }>;
  remove: (partnerId: string) => Promise<boolean>;
  /** Copy link worked (Home's checklist counts it as inviting). Fire and forget. */
  copied: () => unknown;
  /** The new link and the email that now carries it, or null when it couldn't be made. */
  newLink: () => Promise<{ link: string; email: { subject: string; html: string } } | null>;
}

/** What the styleguide opens the page with. */
export type InviteOpen = { email?: string; sent?: string; removing?: string; newLink?: boolean };

export function InvitePanel({ view, actions, openAtStart = {} }: { view: InviteView; actions: InviteActions; openAtStart?: InviteOpen }) {
  const [link, setLink] = useState(view.link);
  const [email, setEmail] = useState(actions.email);
  const [partners, setPartners] = useState(view.partners);
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const [emailing, setEmailing] = useState(openAtStart.email !== undefined);
  const [address, setAddress] = useState(openAtStart.email ?? "");
  const [error, setError] = useState<string | undefined>();
  const [sentTo, setSentTo] = useState<string | null>(openAtStart.sent ?? null);
  const [busy, setBusy] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(openAtStart.removing ?? null);
  const [renewing, setRenewing] = useState(openAtStart.newLink ?? false);
  const [note, setNote] = useState<string | null>(null);

  const full = partners.length >= view.seats;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied("yes");
      void Promise.resolve(actions.copied()).catch(() => undefined);
    } catch {
      setCopied("failed");
    }
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const to = cleanEmail(address);
    if (!looksLikeEmail(to)) {
      setError(EMAIL_ERROR);
      return;
    }
    setError(undefined);
    setBusy("send");
    const result = await actions.send(to).catch(() => ({ ok: false, tooMany: false }));
    const why = result.ok
      ? undefined
      : result.tooMany
        ? "That's a lot of invites in a short time. Wait a while, then try again."
        : await whyNotSaved("The email didn't send. Try again in a moment.");
    setBusy(null);
    if (why) {
      setError(why);
      return;
    }
    setSentTo(to);
    setEmailing(false);
    setAddress("");
  }

  async function remove(id: string) {
    setBusy(`remove:${id}`);
    const ok = await actions.remove(id).catch(() => false);
    const why = ok ? null : await whyNotSaved("That didn't save. Try again.");
    setBusy(null);
    setRemoving(null);
    if (ok) setPartners((list) => list.filter((p) => p.id !== id));
    setNote(why);
  }

  async function renew() {
    setBusy("renew");
    const next = await actions.newLink().catch(() => null);
    const why = next ? null : await whyNotSaved("That didn't save. Try again.");
    setBusy(null);
    setRenewing(false);
    if (next) {
      setLink(next.link);
      setEmail(next.email);
      setCopied(null);
      setNote("New link made. The old one no longer works.");
    } else setNote(why);
  }

  return (
    <MotionRoot>
      <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-block pb-block">
        <h1 className="text-hero font-light text-balance">Invite a partner</h1>
        <p className="mt-2 text-lead">{view.matchup}</p>
        <p className="text-slate">{view.when}</p>
        <p className="mt-6 max-w-[38rem] text-lead text-slate">
          Your partner gets their own board and their own mic for this game. A name either of you says opens on both boards. It&rsquo;s free.
        </p>

        <div className="mt-section grid gap-x-14 gap-y-section lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <section aria-labelledby="invite-send">
            <h2 id="invite-send" className="text-title font-light">
              Send the link
            </h2>
            {view.ended ? (
              <p className="mt-3 text-slate">This game is over, so the link no longer works.</p>
            ) : full ? (
              <p className="mt-3 text-slate">Both seats are taken. Remove a partner to invite someone else.</p>
            ) : (
              <>
                <p className="mt-3 border-b border-edge py-3 text-body [overflow-wrap:anywhere] text-ink" aria-label="The game's link">
                  {link}
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Button onClick={copy}>{copied === "yes" ? "Link copied" : "Copy link"}</Button>
                  <Button
                    variant="glass"
                    aria-expanded={emailing}
                    onClick={() => {
                      setEmailing((was) => !was);
                      setSentTo(null);
                      setError(undefined);
                    }}
                  >
                    Email it
                  </Button>
                </div>
                <p className="mt-3 min-h-[1.6em] text-slate" aria-live="polite">
                  {copied === "yes"
                    ? "Paste it into a text or an email to your partner."
                    : copied === "failed"
                      ? "Couldn't copy. Select the link above and copy it yourself."
                      : sentTo
                        ? `Sent to ${sentTo}.`
                        : ""}
                </p>

                <AnimatePresence initial={false}>
                  {emailing ? (
                    <motion.form
                      key="email"
                      method="post"
                      noValidate
                      onSubmit={send}
                      variants={presets.rise}
                      initial="hidden"
                      animate="shown"
                      exit="exit"
                      className="mt-4"
                    >
                      <LineInput
                        label="Your partner's email"
                        type="email"
                        name="email"
                        autoComplete="off"
                        inputMode="email"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        error={error}
                        hint="StatCast sends it once and doesn't keep the address."
                      />
                      <p className="mt-6 text-slate">The email they get:</p>
                      <dl className="mt-2 grid grid-cols-[5rem_minmax(0,1fr)] gap-y-1">
                        <dt className="text-slate">To</dt>
                        <dd className="[overflow-wrap:anywhere]">{address.trim() || "Your partner"}</dd>
                        <dt className="text-slate">Subject</dt>
                        <dd>{email.subject}</dd>
                      </dl>
                      <EmailPreview title="The invite email" html={email.html} className="mt-3 block w-full rounded-tile border border-rule bg-white" />
                      <div className="mt-6 flex flex-wrap gap-3">
                        <Button type="submit" working={busy === "send"}>
                          Send the email
                        </Button>
                        <Button
                          variant="quiet"
                          onClick={() => {
                            setEmailing(false);
                            setError(undefined);
                          }}
                        >
                          Cancel
                        </Button>
                      </div>
                    </motion.form>
                  ) : null}
                </AnimatePresence>
              </>
            )}
          </section>

          <section aria-labelledby="invite-partners">
            <h2 id="invite-partners" className="flex items-baseline justify-between gap-4 text-title font-light">
              Partners
              <span className="text-body text-slate">
                {partners.length} of {view.seats}
              </span>
            </h2>
            {partners.length === 0 ? (
              <p className="mt-3 text-slate">
                {view.ended ? "No one joined this game." : `No one has joined yet. Up to ${view.seats} partners can join, until you end the game.`}
              </p>
            ) : (
              <ul className="mt-2">
                {partners.map((partner) => (
                  <li key={partner.id} className="border-b border-rule py-3">
                    <div className="flex min-h-12 items-center gap-4">
                      <span className="min-w-0 flex-1">
                        <span className="block text-lead">{partner.name}</span>
                        <span className="block text-slate">{partner.joined}</span>
                      </span>
                      {!view.ended && removing !== partner.id ? (
                        <Button variant="quiet" onClick={() => setRemoving(partner.id)}>
                          Remove
                        </Button>
                      ) : null}
                    </div>
                    {!view.ended && removing === partner.id ? (
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
                        <p className="w-full text-slate">
                          Remove {inSentence(partner.name)}? Their board stops getting your tiles, and the link won&rsquo;t let them back in.
                        </p>
                        <Button working={busy === `remove:${partner.id}`} onClick={() => remove(partner.id)}>
                          Remove
                        </Button>
                        <Button variant="quiet" onClick={() => setRemoving(null)}>
                          {keepLabel(partner.name)}
                        </Button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}

            {!view.ended ? (
              <div className="mt-8">
                {renewing ? (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <p className="w-full text-slate">Make a new link? The old one stops working. Partners who already joined stay in.</p>
                    <Button variant="glass" working={busy === "renew"} onClick={renew}>
                      Make a new link
                    </Button>
                    <Button variant="quiet" onClick={() => setRenewing(false)}>
                      Keep this link
                    </Button>
                  </div>
                ) : (
                  <>
                    <Button variant="quiet" className="-ml-3" onClick={() => setRenewing(true)}>
                      Make a new link
                    </Button>
                    <p className="text-slate">If the link went to the wrong person.</p>
                  </>
                )}
              </div>
            ) : null}
            <p className="mt-3 min-h-[1.6em] text-slate" aria-live="polite">
              {note ?? ""}
            </p>
          </section>
        </div>
      </main>
    </MotionRoot>
  );
}
