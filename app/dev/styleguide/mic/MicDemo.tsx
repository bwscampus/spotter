"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { MicGatePanel, type HelpBrowser, type MicGateState } from "@/components/live/MicGate";
import { MockLive } from "../test-board/MockLive";

const BROWSERS: readonly HelpBrowser[] = ["chrome", "edge", "safari"];

export function MicDemo() {
  const params = useSearchParams();
  const asked = params.get("browser") as HelpBrowser | null;
  const browser = asked && BROWSERS.includes(asked) ? asked : "chrome";
  const [state, setState] = useState<MicGateState | null>(params.get("state") === "blocked" ? "blocked" : "ask");
  return (
    <MockLive>
      {state ? (
        <MicGatePanel state={state} browser={browser} onTurnOn={() => setState("blocked")} onTryAgain={() => setState(null)} onClose={() => setState(null)} />
      ) : null}
    </MockLive>
  );
}
