"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ds/Button";
import { ChoicePill } from "@/components/ds/ChoicePill";
import { LineArea, LineInput } from "@/components/ds/LineInput";
import { CONTACT_LIMITS, CONTACT_TOPICS, EMAIL_ERROR, messageError, readContact, type ContactField, type ContactTopic } from "@/lib/contact";

// The Contact form (Claude's call, Dec 6): a topic, your email, the message,
// Send. Fields are checked when Send is pressed, never on every keystroke.

type Outcome = { kind: "idle" } | { kind: "sending" } | { kind: "sent"; email: string } | { kind: "failed"; why: string };

export function ContactForm({ replyTime }: { replyTime: string }) {
  const [topic, setTopic] = useState<ContactTopic>("help");
  const [bad, setBad] = useState<ContactField[]>([]);
  const [message, setMessage] = useState("");
  const [outcome, setOutcome] = useState<Outcome>({ kind: "idle" });
  const done = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (outcome.kind === "sent") done.current?.focus();
  }, [outcome]);
  useEffect(() => {
    if (bad.length > 0) form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [bad]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (outcome.kind === "sending") return;
    const data = new FormData(event.currentTarget);
    const body = { topic, name: data.get("name"), email: data.get("email"), message: data.get("message"), website: data.get("website") };
    const read = readContact(body);
    if (!read.ok) {
      setBad(read.fields);
      return;
    }
    setBad([]);
    setOutcome({ kind: "sending" });
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        credentials: "same-origin",
      });
      const answer = (await response.json().catch(() => null)) as { ok?: boolean; error?: string; fields?: ContactField[] } | null;
      if (response.ok && answer?.ok) return setOutcome({ kind: "sent", email: read.message.email });
      if (response.status === 400 && answer?.fields?.length) {
        setBad(answer.fields);
        return setOutcome({ kind: "idle" });
      }
      setOutcome({ kind: "failed", why: answer?.error ?? "That didn't send. Try again in a moment." });
    } catch {
      setOutcome({ kind: "failed", why: "That didn't send. Check your connection and try again." });
    }
  }

  if (outcome.kind === "sent") {
    return (
      <div ref={done} tabIndex={-1} role="status" className="outline-none">
        <p className="text-title font-light">Sent. Thanks for writing.</p>
        <p className="mt-2 text-slate">
          We&apos;ll reply to {outcome.email}, {replyTime}.
        </p>
        <Button
          variant="quiet"
          className="mt-4 -ml-3"
          onClick={() => {
            setMessage("");
            setOutcome({ kind: "idle" });
          }}
        >
          Send another
        </Button>
      </div>
    );
  }

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex flex-col gap-6">
      <fieldset>
        <legend className="mb-2 text-slate">What&apos;s it about?</legend>
        <div className="flex flex-wrap gap-2">
          {CONTACT_TOPICS.map((each) => (
            <ChoicePill key={each.id} selected={topic === each.id} onClick={() => setTopic(each.id)}>
              {each.label}
            </ChoicePill>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-6 sm:grid-cols-2">
        <LineInput name="name" label="Your name (optional)" autoComplete="name" maxLength={CONTACT_LIMITS.name} />
        <LineInput
          name="email"
          type="email"
          label="Your email"
          autoComplete="email"
          maxLength={CONTACT_LIMITS.email}
          error={bad.includes("email") ? EMAIL_ERROR : undefined}
        />
      </div>
      <LineArea
        name="message"
        label="Message"
        value={message}
        onChange={(event) => setMessage(event.target.value)}
        hint="For a file that didn't read right, say the team and the kind of file. Don't attach it."
        error={bad.includes("message") ? messageError(message) : undefined}
      />
      {/* Not for people: a script that fills every box gives itself away here. Hidden from screen readers and the keyboard too. */}
      <div aria-hidden="true" className="hidden">
        <label htmlFor="contact-website">Leave this empty</label>
        <input id="contact-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      {outcome.kind === "failed" ? (
        <p role="alert" className="text-danger">
          {outcome.why}
        </p>
      ) : null}
      <div>
        <Button type="submit" working={outcome.kind === "sending"} disabled={outcome.kind === "sending"}>
          Send
        </Button>
      </div>
    </form>
  );
}
