"use client";

import { useEffect, useState } from "react";
import type { EmailKind } from "@/lib/email/gameEmails";
import { EmailOff } from "./EmailOff";

// The real /unsubscribe page's moving part: it turns the email off when the
// page opens (a POST, never the GET a link scanner makes), then shows EmailOff.
// Nothing shows while that quick save runs (Jed: quick actions show nothing).
// If it can't save, twice, the page says the link doesn't work and points to
// Profile, Notifications, where the switch is too.

async function save(token: string, on: boolean): Promise<boolean> {
  try {
    const response = await fetch("/api/unsubscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ t: token, on }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export function Unsubscribe({ token, kind }: { token: string; kind: EmailKind | null }) {
  const [state, setState] = useState<"saving" | "off" | "failed">(kind ? "saving" : "failed");

  useEffect(() => {
    if (!kind) return;
    let live = true;
    void (async () => {
      const ok = (await save(token, false)) || (await save(token, false));
      if (live) setState(ok ? "off" : "failed");
    })();
    return () => {
      live = false;
    };
  }, [token, kind]);

  if (state === "saving") return null;
  return <EmailOff kind={state === "off" ? kind : null} onTurnBackOn={() => save(token, true)} />;
}
