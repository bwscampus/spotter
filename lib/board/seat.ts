import type { AnnouncerRole } from "@/lib/onboarding/about";
import type { Seat } from "./types";

/**
 * The board seat for an announcer, from what they said in "About you". Someone
 * who only does public address gets the PA seat: number, name and
 * pronunciation, nothing else. Settings can set the seat directly from build
 * phase 10; until then this is the only source.
 */
export function seatFor(roles: readonly AnnouncerRole[]): Seat {
  if (roles.length > 0 && roles.every((role) => role === "public_address")) return "pa";
  const callsPlays = roles.some((role) => role === "tv_pbp" || role === "radio_pbp");
  const color = roles.some((role) => role === "tv_color" || role === "radio_color");
  return color && !callsPlays ? "color" : "pbp";
}
