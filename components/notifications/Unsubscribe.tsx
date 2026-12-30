"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ds/Button";
import type { EmailKind } from "@/lib/email/gameEmails";
import { EmailOff } from "./EmailOff";

// The real /unsubscribe page's moving part: it turns the email off when the
// page opens (a POST, never the GET a link scanner makes), then shows EmailOff.
// Nothing shows while that quick save runs (Jed: quick actions show nothing).
// A link the server doesn't know points to Profile, Notifications, where the
// switch is too. A save that didn't come through, twice, says so and tries again.
//
// Turned back on, the address says so (on=1), so a refresh or a tab the browser
// brings back later shows that, and never turns the email off again.

type Saved = "ok" | "bad_link" | "failed";

async function save(token: string, on: boolean): Promise<Saved> {
  try {
    const response = await fetch("/api/unsubscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ t: token, on }),
    });
    return response.ok ? "ok" : response.status === 404 ? "bad_link" : "failed";
  } catch {
    return "failed";
  }
}

async function turnOff(token: string): Promise<Saved> {
  const first = await save(token, false);
  return first === "failed" ? save(token, false) : first;
}

export function Unsubscribe({ token, kind, on = false }: { token: string; kind: EmailKind | null; on?: boolean }) {
  const [state, setState] = useState<"saving" | Saved>(!kind ? "bad_link" : on ? "ok" : "saving");

  useEffect(() => {
    if (!kind || on) return;
    let live = true;
    void turnOff(token).then((saved) => live && setState(saved));
    return () => {
      live = false;
    };
  }, [token, kind, on]);

  const turnBackOn = useCallback(async () => {
    if ((await save(token, true)) !== "ok") return false;
    window.history.replaceState(null, "", `/unsubscribe?t=${encodeURIComponent(token)}&on=1`);
    return true;
  }, [token]);

  if (state === "saving") return null;
  if (state === "failed") {
    return (
      <div className="w-full max-w-[480px]">
        <h1 className="text-heading font-light">Those emails are still on</h1>
        <p role="alert" className="mt-4 text-lead text-slate">
          We couldn&rsquo;t turn them off just now. Check your connection, then try again.
        </p>
        <Button className="mt-8" onClick={() => void turnOff(token).then(setState)}>
          Try again
        </Button>
      </div>
    );
  }
  return <EmailOff kind={state === "ok" ? kind : null} startOn={on} onTurnBackOn={turnBackOn} />;
}
