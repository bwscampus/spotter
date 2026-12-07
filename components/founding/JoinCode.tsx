"use client";

import { useEffect } from "react";
import { CodePanel, type CodeAnswer } from "@/components/founding/CodePanel";
import { track } from "@/lib/analytics/track";

// Once per page load: React runs effects twice in development.
let viewed = false;

/** /join wired up: join_viewed once, and the action. */
export function JoinCode({ initialCode, next, submit }: { initialCode: string; next: string; submit: (code: string, next: string) => Promise<CodeAnswer> }) {
  useEffect(() => {
    if (viewed) return;
    viewed = true;
    track("join_viewed");
  }, []);
  return <CodePanel initialCode={initialCode} submit={(code) => submit(code, next)} go={(to) => window.location.assign(to)} />;
}
