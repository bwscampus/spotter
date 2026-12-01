"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ds/Button";
import { ErrorSummary, type FieldError } from "@/components/ds/ErrorSummary";
import { TextAreaField, TextField } from "@/components/ds/Field";
import { api } from "@/lib/apiClient";
import { CONTACT_ERRORS, CONTACT_LIMITS, CONTACT_TOPICS, readContact, type ContactField, type ContactTopic } from "@/lib/site/contact";

// =============================================================================
// The contact form (design: W-Contact, W-Contact-Error, W-Contact-Sent).
// Fields are checked when Send is pressed, never on every keystroke. A failed
// send lists what to fix at the top and moves the keyboard there.
// =============================================================================

const FIELD_IDS: Record<ContactField, string> = { email: "contact-email", message: "contact-message" };

type Outcome = { kind: "idle" } | { kind: "sending" } | { kind: "sent"; email: string } | { kind: "failed"; why: string };

export function ContactForm({ fallbackEmail }: { /** Where to write if the form itself fails. */ fallbackEmail: string }) {
  const [topic, setTopic] = useState<ContactTopic>("help");
  const [bad, setBad] = useState<ContactField[]>([]);
  const [outcome, setOutcome] = useState<Outcome>({ kind: "idle" });
  const summary = useRef<HTMLDivElement>(null);
  const done = useRef<HTMLDivElement>(null);

  // The error list only exists once there are errors, so the keyboard moves to it after it is drawn.
  useEffect(() => {
    if (bad.length > 0) summary.current?.focus();
  }, [bad]);
  useEffect(() => {
    if (outcome.kind === "sent") done.current?.focus();
  }, [outcome]);

  const errors: FieldError[] = bad.map((field) => ({ fieldId: FIELD_IDS[field], message: CONTACT_ERRORS[field] }));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (outcome.kind === "sending") return;
    const form = new FormData(event.currentTarget);
    const body = { topic, name: form.get("name"), email: form.get("email"), message: form.get("message"), website: form.get("website") };
    const read = readContact(body);
    if (!read.ok) {
      setBad(read.fields);
      return;
    }
    setBad([]);
    setOutcome({ kind: "sending" });
    const sent = await api<{ ok: true }>("POST", "/api/contact", body);
    if (sent.ok) setOutcome({ kind: "sent", email: read.message.email });
    else if (sent.status === 400) {
      // The server's check is stricter than the browser's. The email is the field it can disagree about.
      setBad(["email"]);
      setOutcome({ kind: "idle" });
    }
    else if (sent.status === 429) setOutcome({ kind: "failed", why: `That's a lot of messages in an hour. Email ${fallbackEmail} instead.` });
    else setOutcome({ kind: "failed", why: `That didn't send. Check your connection and try again, or email ${fallbackEmail}.` });
  }

  const sent = outcome.kind === "sent";
  return (
    <section aria-labelledby="contact-band" className="min-w-0 flex-[1.2_1_min(440px,100%)] border-2 border-sb-ink bg-white shadow-sb-hard">
      <h2 id="contact-band" className="m-0 bg-sb-ink px-4 py-2.5 font-sb-cond text-[15px] leading-none font-bold tracking-[.08em] text-sb-paper">
        {sent ? "MESSAGE SENT" : "SEND A MESSAGE"}
      </h2>
      {sent ? (
        <div ref={done} tabIndex={-1} role="status" className="p-[clamp(20px,4vw,32px)]">
          <h3 className="m-0 font-sb-cond text-3xl leading-[1.05] font-bold">Got it. Thanks.</h3>
          <p className="mt-2.5 mb-0 text-[17px] leading-[1.55] text-sb-ink-2">I&apos;ll reply to {outcome.email}.</p>
          <Button variant="ink" className="mt-5 min-h-[50px] px-6 text-[17px]" onClick={() => setOutcome({ kind: "idle" })}>
            Send another
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="flex flex-col gap-[18px] p-[clamp(20px,4vw,32px)]">
          <ErrorSummary ref={summary} errors={errors} />
          {outcome.kind === "failed" && (
            <p role="alert" className="m-0 border-2 border-sb-stamp bg-sb-stamp-fill px-3.5 py-3 text-[15px] font-semibold">
              {outcome.why}
            </p>
          )}
          <fieldset className="m-0 border-0 p-0">
            <legend className="mb-1.5 block p-0 text-sm font-semibold">What&apos;s this about?</legend>
            <div className="flex flex-wrap gap-2">
              {CONTACT_TOPICS.map((each) => (
                <label
                  key={each.id}
                  className="sb-ring-within flex min-h-11 cursor-pointer items-center gap-2.5 border-2 border-sb-ink bg-white px-3 text-[15px] font-medium has-checked:bg-sb-highlighter"
                >
                  <input
                    type="radio"
                    name="topic"
                    value={each.id}
                    checked={topic === each.id}
                    onChange={() => setTopic(each.id)}
                    className="m-0 h-[18px] w-[18px] accent-sb-stamp"
                  />
                  {each.label}
                </label>
              ))}
            </div>
          </fieldset>
          <TextField id="contact-name" name="name" label="Your name" autoComplete="name" maxLength={CONTACT_LIMITS.name} className="h-12 text-[17px]" />
          <TextField
            id={FIELD_IDS.email}
            name="email"
            type="email"
            label="Email"
            autoComplete="email"
            maxLength={CONTACT_LIMITS.email}
            error={bad.includes("email") ? CONTACT_ERRORS.email : undefined}
            className="h-12 text-[17px]"
          />
          <TextAreaField
            id={FIELD_IDS.message}
            name="message"
            label="Message"
            rows={6}
            maxLength={CONTACT_LIMITS.message}
            hint="For a bad roster read, name the team and the file type. Don't attach the file."
            error={bad.includes("message") ? CONTACT_ERRORS.message : undefined}
            className="resize-y text-[17px] leading-normal"
          />
          {/* Not for people: a script that fills in every box gives itself away here. Hidden from screen readers and the keyboard too. */}
          <div aria-hidden="true" className="hidden">
            <label htmlFor="contact-website">Leave this empty</label>
            <input id="contact-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <Button type="submit" variant="primary" disabled={outcome.kind === "sending"} className="min-h-[50px] px-6 text-[17px]">
              {outcome.kind === "sending" ? "Sending…" : "Send message"}
            </Button>
            <span className="text-sm text-sb-ink-3">Or email {fallbackEmail}</span>
          </div>
        </form>
      )}
    </section>
  );
}
