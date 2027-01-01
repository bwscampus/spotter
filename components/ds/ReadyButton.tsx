"use client";

import type { ComponentProps } from "react";
import { useHydrated } from "@/lib/useHydrated";

/**
 * A button that does something when it's pressed. It's off until the page's code has arrived: on slow wifi the page is there
 * to read first, and a press that early went nowhere, without a word.
 */
export function ReadyButton({ disabled, ...props }: ComponentProps<"button">) {
  const ready = useHydrated();
  return <button {...props} disabled={disabled || !ready} />;
}
