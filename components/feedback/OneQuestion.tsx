"use client";

import { useState } from "react";
import { Button } from "@/components/ds/Button";
import { LineInput } from "@/components/ds/LineInput";
import { cn } from "@/lib/utils";
import { whyNotSaved } from "@/lib/whyNotSaved";

// The spec's two optional questions (Usage Analytics): one line and Send, no
// box, nothing asked twice. Skipping is simply not answering. The words go to
// StatCast's own table for job stories and nowhere else.

const MAX = 280;

export function OneQuestion({
  question,
  onSend,
  className,
}: {
  question: string;
  /** False when nothing was kept. */
  onSend: (answer: string) => Promise<boolean>;
  className?: string;
}) {
  const [answer, setAnswer] = useState("");
  const [state, setState] = useState<"open" | "sending" | "sent">("open");
  const [failed, setFailed] = useState<string>();
  if (state === "sent") {
    return (
      <p className={cn("text-slate", className)} role="status">
        Thanks. We read every answer.
      </p>
    );
  }
  return (
    <form
      className={cn("flex max-w-[640px] flex-wrap items-end gap-x-3 gap-y-2", className)}
      onSubmit={async (event) => {
        event.preventDefault();
        if (!answer.trim() || state === "sending") return;
        setState("sending");
        setFailed(undefined);
        const ok = await onSend(answer.trim()).catch(() => false);
        if (!ok) setFailed(await whyNotSaved("That didn't send. Try again in a moment."));
        setState(ok ? "sent" : "open");
      }}
    >
      <LineInput
        className="min-w-[240px] flex-1"
        label={`${question} (optional)`}
        value={answer}
        maxLength={MAX}
        hint="Please leave out players' names."
        onChange={(event) => setAnswer(event.target.value)}
        error={failed}
      />
      <Button type="submit" variant="quiet" disabled={!answer.trim() || state === "sending"}>
        Send
      </Button>
    </form>
  );
}
