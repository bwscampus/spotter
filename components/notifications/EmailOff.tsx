"use client";

import { useState } from "react";
import { Button, ButtonLink } from "@/components/ds/Button";
import { APP_NAME } from "@/lib/brand";
import type { EmailKind } from "@/lib/email/gameEmails";
import { SIGN_IN_PATH } from "@/lib/nav";

// Where an email's "Turn off" link lands (Jed, Dec 6: one click turns that
// kind of email off). It's already off when this shows; one button turns it
// back on. A link that can't be read says so and points to Profile.

const WORDS: Record<EmailKind, { name: string; gone: string }> = {
  reminders: { name: "Reminder emails", gone: "You won't get game-day reminders anymore." },
  recaps: { name: "Recap emails", gone: "You won't get a recap the morning after a game anymore." },
  tips: { name: "Tips", gone: "You won't get tips or season news anymore." },
};

export function EmailOff({
  kind,
  startOn = false,
  onTurnBackOn,
}: {
  kind: EmailKind | null;
  /** Already turned back on, and the page opened again. */
  startOn?: boolean;
  onTurnBackOn: () => Promise<boolean>;
}) {
  const [state, setState] = useState<"off" | "working" | "on" | "failed">(startOn ? "on" : "off");

  if (!kind) {
    return (
      <div className="w-full max-w-[480px]">
        <h1 className="text-heading font-light">That link doesn&rsquo;t work</h1>
        <p className="mt-4 text-lead text-slate">Sign in, then turn emails on or off in your profile, under Notifications.</p>
        <ButtonLink href={SIGN_IN_PATH} className="mt-8">
          Sign in
        </ButtonLink>
      </div>
    );
  }

  const words = WORDS[kind];
  const on = state === "on";
  return (
    <div className="w-full max-w-[480px]">
      <h1 className="text-heading font-light">
        {words.name} {on ? "are on again" : "are off"}
      </h1>
      <p role="status" className="mt-4 text-lead text-slate">
        {on ? `You'll get them again.` : words.gone} Sign-in links still come whenever you ask for one.
      </p>
      {on ? null : (
        <Button
          variant="glass"
          className="mt-8"
          working={state === "working"}
          onClick={async () => {
            setState("working");
            setState((await onTurnBackOn()) ? "on" : "failed");
          }}
        >
          Turn back on
        </Button>
      )}
      {state === "failed" ? (
        <p role="alert" className="mt-4 text-danger">
          That didn&rsquo;t save. Try again.
        </p>
      ) : null}
      <p className="mt-10 text-slate">Change any {APP_NAME} email in your profile, under Notifications.</p>
    </div>
  );
}
