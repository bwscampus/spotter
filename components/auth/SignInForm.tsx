"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ds/Button";
import { GoogleMark } from "@/components/ds/GoogleMark";
import { LineInput } from "@/components/ds/LineInput";
import { MotionRoot } from "@/components/ds/MotionRoot";
import { APP_NAME } from "@/lib/brand";
import { cleanEmail, EMAIL_ERROR, looksLikeEmail } from "@/lib/email/address";
import { SIGN_IN_LINK_MINUTES } from "@/lib/email/signInEmail";
import { presets } from "@/lib/motion/presets";
import { OFFLINE } from "@/lib/uploadWhy";
import { useHydrated } from "@/lib/useHydrated";

export type SignInActions = {
  /** Starts Google's sign-in; the page leaves for Google. */
  google: () => Promise<{ ok: boolean }>;
  /** Asks for a sign-in link to this address. ok is false only when it couldn't be sent. */
  sendLink: (email: string) => Promise<{ ok: boolean; tooMany?: boolean }>;
};

/** The Sign-In screen (SPEC, Sign-In Screen): Google, or a link by email, then "Check your email". */
/** Which Sign-In screen: a laptop's, or a phone's, which sends StatCast on to the laptop (Jed, Dec 2). */
export type SignInVariant = "laptop" | "phone";

/** Another page that signs people in (the Join page) gives its own heading and line. */
export type SignInIntro = { heading: string; lead: string };

/** No wifi is the one reason they can fix; signed out is no news here. */
const notSent = (otherwise: string) => (navigator.onLine ? otherwise : OFFLINE);

export function SignInForm({
  actions,
  notice,
  variant = "laptop",
  intro,
}: {
  actions: SignInActions;
  notice?: string;
  variant?: SignInVariant;
  intro?: SignInIntro;
}) {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | undefined>();
  const [problem, setProblem] = useState<string | undefined>(notice);
  const [busy, setBusy] = useState<"google" | "link" | null>(null);
  const [resent, setResent] = useState(false);
  const hydrated = useHydrated();
  const blocked = busy !== null || !hydrated;

  async function send(address: string) {
    setBusy("link");
    setProblem(undefined);
    const result = await actions.sendLink(address);
    setBusy(null);
    if (result.ok) return true;
    setProblem(
      result.tooMany ? "That's a lot of links in a short time. Wait a few minutes, then try again." : notSent("The link didn't send. Try again in a moment."),
    );
    return false;
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = cleanEmail(email);
    if (!looksLikeEmail(address)) {
      // A line left from an earlier try would say something else went wrong.
      setProblem(undefined);
      setError(EMAIL_ERROR);
      return;
    }
    setError(undefined);
    if (await send(address)) setSentTo(address);
  }

  async function onGoogle() {
    setBusy("google");
    setProblem(undefined);
    const result = await actions.google();
    if (!result.ok) {
      setBusy(null);
      setProblem(notSent("Google sign-in didn't start. Try again, or use your email."));
    }
  }

  return (
    <MotionRoot>
      <div className="w-full max-w-[440px]" aria-live="polite">
        <AnimatePresence mode="wait" initial={false}>
          {sentTo ? (
            <motion.div key="sent" variants={presets.fade} initial="hidden" animate="shown" exit="exit">
              <h1 className="text-heading font-light">Check your email</h1>
              <p className="mt-4 text-lead text-slate">We sent a sign-in link to</p>
              <p className="mt-1 text-lead font-medium [overflow-wrap:anywhere] text-ink">{sentTo}</p>
              <p className="mt-4 text-lead text-slate">It works for {SIGN_IN_LINK_MINUTES} minutes.</p>
              {problem ? <p className="mt-6 text-danger">{problem}</p> : null}
              {resent && !problem ? <p className="mt-6 text-slate">Sent again.</p> : null}
              <div className="mt-10 flex flex-wrap gap-x-2 gap-y-2">
                <Button
                  variant="quiet"
                  className="-ml-3"
                  disabled={busy !== null}
                  working={busy === "link"}
                  onClick={async () => {
                    setResent(false);
                    if (await send(sentTo)) setResent(true);
                  }}
                >
                  Send it again
                </Button>
                <Button
                  variant="quiet"
                  onClick={() => {
                    setSentTo(null);
                    setResent(false);
                    setProblem(undefined);
                  }}
                >
                  Use a different email
                </Button>
              </div>
            </motion.div>
          ) : (
            <motion.div key="form" variants={presets.fade} initial="hidden" animate="shown" exit="exit">
              {intro ? (
                <>
                  <h2 className="text-heading font-light">{intro.heading}</h2>
                  <p className="mt-3 text-lead text-slate">{intro.lead}</p>
                </>
              ) : variant === "phone" ? (
                <>
                  <h1 className="text-heading font-light">Send {APP_NAME} to your laptop</h1>
                  <p className="mt-3 text-lead text-slate">Sign up here and we&rsquo;ll email you a link that opens on your laptop.</p>
                </>
              ) : (
                <>
                  <h1 className="text-heading font-light">Welcome to {APP_NAME}</h1>
                  <p className="mt-3 text-lead text-slate">Sign in, or make an account, in one step.</p>
                </>
              )}
              {problem ? (
                <p role="alert" className="mt-6 text-danger">
                  {problem}
                </p>
              ) : null}
              <Button className="mt-10 w-full" onClick={onGoogle} disabled={blocked} working={busy === "google"}>
                <span className="inline-flex size-7 items-center justify-center rounded-pill bg-white">
                  <GoogleMark className="size-4!" />
                </span>
                Continue with Google
              </Button>
              <div className="my-5 flex items-center gap-4 text-slate" aria-hidden="true">
                <span className="h-px flex-1 bg-rule" />
                or
                <span className="h-px flex-1 bg-rule" />
              </div>
              {/* method="post": even a submit before the page is ready never puts the address in the URL (TECH_RULES, sign-in). */}
              <form method="post" onSubmit={onSubmit} noValidate>
                <LineInput
                  label="Your email"
                  type="email"
                  name="email"
                  autoComplete="email"
                  inputMode="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  error={error}
                />
                <Button type="submit" variant="glass" className="mt-4 w-full" disabled={blocked} working={busy === "link"}>
                  Send me a sign-in link
                </Button>
              </form>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionRoot>
  );
}
