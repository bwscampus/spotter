"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ds/Button";

/** Asks for the page at this address again. */
export function ReloadButton({ children }: { children: ReactNode }) {
  return <Button onClick={() => window.location.reload()}>{children}</Button>;
}
