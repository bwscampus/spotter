"use client";

import { useSearchParams } from "next/navigation";
import { EmailOff } from "@/components/notifications/EmailOff";
import type { EmailKind } from "@/lib/email/gameEmails";

// ?kind=reminders (default), recaps, tips, or bad (a link that can't be read). Nothing is saved.
const KINDS: readonly EmailKind[] = ["reminders", "recaps", "tips"];

export function UnsubscribeDemo() {
  const asked = useSearchParams().get("kind");
  const kind = asked === "bad" ? null : KINDS.includes(asked as EmailKind) ? (asked as EmailKind) : "reminders";
  return <EmailOff key={asked} kind={kind} onTurnBackOn={() => new Promise((done) => setTimeout(() => done(true), 400))} />;
}
