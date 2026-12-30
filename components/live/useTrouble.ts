import { useEffect, useState } from "react";
import type { ConnectionState } from "@/lib/deepgram/DeepgramStream";
import { TROUBLE_AFTER_MS, troubleOf, type Trouble } from "@/lib/live/trouble";

/** The bottom bar's line while the mic is on and its words aren't getting through; null when they are, or it's only been a moment. */
export function useTrouble(micOn: boolean, connection: ConnectionState, meanwhile?: string): Trouble | null {
  const down = micOn && connection.status !== "open";
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!down) return;
    const timer = window.setTimeout(() => setLate(true), TROUBLE_AFTER_MS);
    return () => {
      window.clearTimeout(timer);
      setLate(false);
    };
  }, [down]);
  if (!down) return null;
  const trouble = troubleOf(connection, meanwhile);
  return trouble?.alert || late ? trouble : null;
}
