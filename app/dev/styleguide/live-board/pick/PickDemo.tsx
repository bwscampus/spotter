"use client";

import { useSearchParams } from "next/navigation";
import { LayoutPicker } from "../board/LayoutPicker";
import { SPORTS, type SportKey } from "../board/sports";

export function PickDemo() {
  const key = (useSearchParams().get("sport") ?? "basketball") as SportKey;
  const sport = SPORTS[key] ?? SPORTS.basketball;
  return <LayoutPicker sportKey={SPORTS[key] ? key : "basketball"} sport={sport} />;
}
