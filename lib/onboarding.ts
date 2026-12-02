// Onboarding screen 1 (SPEC, User Onboarding): the person's name, the sports
// they call and the kind of announcing they do. The codes are what the
// database keeps (users.sports, users.announcer_roles); the labels are what
// the screen shows.

export type SportCode = "football" | "basketball" | "ice_hockey" | "volleyball" | "baseball" | "soccer" | "softball" | "lacrosse" | "water_polo" | "other";

/** In the order the screen shows them. `soon` sports are drawn dotted: picked to tell us what to build next. */
export const SPORTS: readonly { code: SportCode; label: string; soon: boolean }[] = [
  { code: "football", label: "Football", soon: false },
  { code: "basketball", label: "Basketball", soon: false },
  { code: "ice_hockey", label: "Ice hockey", soon: false },
  { code: "volleyball", label: "Volleyball", soon: false },
  { code: "baseball", label: "Baseball", soon: false },
  { code: "soccer", label: "Soccer", soon: true },
  { code: "softball", label: "Softball", soon: true },
  { code: "lacrosse", label: "Lacrosse", soon: true },
  { code: "water_polo", label: "Water polo", soon: true },
  { code: "other", label: "Other", soon: true },
];

export type RoleCode = "public_address" | "play_by_play" | "color";

export const ROLES: readonly { code: RoleCode; label: string }[] = [
  { code: "public_address", label: "PA" },
  { code: "play_by_play", label: "Play-by-play" },
  { code: "color", label: "Color" },
];

export const NAME_MAX = 80;
export const OTHER_SPORTS_MAX = 10;
export const OTHER_SPORT_MAX = 40;

/** What the screen sends: everything picked or typed so far. */
export type AboutYou = {
  name: string;
  sports: SportCode[];
  otherSports: string;
  roles: RoleCode[];
};

/** What the database keeps: cleaned, codes checked, Other split into labels. name null means "leave the name as it is". */
export type CleanAboutYou = {
  name: string | null;
  sports: SportCode[];
  otherSports: string[];
  roles: RoleCode[];
};

const SPORT_CODES = new Set<string>(SPORTS.map((s) => s.code));
const ROLE_CODES = new Set<string>(ROLES.map((r) => r.code));

const isStringList = (value: unknown): value is string[] => Array.isArray(value) && value.length <= 50 && value.every((v) => typeof v === "string");

/** Spaces and control characters squeezed to single spaces, trimmed. */
const tidy = (text: string) => text.replace(/[\s\u0000-\u001f\u007f]+/g, " ").trim();

/**
 * "Wrestling, track and field" → ["Wrestling", "track and field"]: split at
 * commas, semicolons and new lines, blanks and repeats dropped (case ignored),
 * each cut to 40 characters, at most 10 (users.other_sports, 0026).
 */
export function splitOtherSports(line: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const piece of line.split(/[,;\n]/)) {
    const label = tidy(piece).slice(0, OTHER_SPORT_MAX).trim();
    const key = label.toLowerCase();
    if (!label || seen.has(key)) continue;
    seen.add(key);
    out.push(label);
    if (out.length === OTHER_SPORTS_MAX) break;
  }
  return out;
}

/**
 * The screen's answers as the database keeps them, or null when they aren't
 * the shape the screen sends. Unknown codes are dropped. An empty name means
 * "keep the one we have" (Not now with nothing typed). Other's labels count
 * only when Other is picked, and picking Other keeps 'other' in sports.
 */
export function cleanAboutYou(input: unknown): CleanAboutYou | null {
  if (typeof input !== "object" || input === null) return null;
  const { name, sports, otherSports, roles } = input as Record<string, unknown>;
  if (typeof name !== "string" || name.length > 1000 || typeof otherSports !== "string" || otherSports.length > 2000) return null;
  if (!isStringList(sports) || !isStringList(roles)) return null;
  const cleanName = tidy(name).slice(0, NAME_MAX).trim();
  const pickedSports = [...new Set(sports.filter((s) => SPORT_CODES.has(s)))] as SportCode[];
  return {
    name: cleanName || null,
    sports: pickedSports,
    otherSports: pickedSports.includes("other") ? splitOtherSports(otherSports) : [],
    roles: [...new Set(roles.filter((r) => ROLE_CODES.has(r)))] as RoleCode[],
  };
}

// Onboarding screen 2: how they heard about us (SPEC, User Onboarding). The
// pick is a code (users.how_heard); for the ones with a follow-up, the person
// types which one (Jed, Dec 2), kept as typed (users.how_heard_which).

export type HeardCode = "announcer" | "search" | "ai" | "social" | "other";

/** In the order the screen shows them. `ask` is the follow-up line's label; none means one tap moves on. */
export const HEARD: readonly { code: HeardCode; label: string; ask?: string }[] = [
  { code: "announcer", label: "Another announcer" },
  { code: "search", label: "Search engine", ask: "Which search engine?" },
  { code: "ai", label: "AI", ask: "Which AI?" },
  { code: "social", label: "Social media", ask: "Which social media?" },
  { code: "other", label: "Other", ask: "What was it?" },
];

export const HEARD_WHICH_MAX = 40;

/** What screen 2 sends: the pick (null when none) and what was typed. */
export type HowHeard = { heard: HeardCode | null; which: string };

/** What the database keeps: which is null when nothing was typed or the pick has no follow-up. */
export type CleanHowHeard = { heard: HeardCode | null; which: string | null };

const HEARD_CODES = new Set<string>(HEARD.map((h) => h.code));

/** Screen 2's answer as the database keeps it, or null when it isn't the shape the screen sends. An unknown code reads as no pick. */
export function cleanHowHeard(input: unknown): CleanHowHeard | null {
  if (typeof input !== "object" || input === null) return null;
  const { heard, which } = input as Record<string, unknown>;
  if ((heard !== null && typeof heard !== "string") || typeof which !== "string" || which.length > 1000) return null;
  const code = heard !== null && HEARD_CODES.has(heard) ? (heard as HeardCode) : null;
  const asks = code !== null && HEARD.some((h) => h.code === code && h.ask);
  const typed = asks ? tidy(which).slice(0, HEARD_WHICH_MAX).trim() : "";
  return { heard: code, which: typed || null };
}

/** True when a save's next address leaves onboarding (anywhere but a /welcome screen), so the form plays its exit. */
export function endsOnboarding(goTo: string): boolean {
  const path = goTo.split(/[?#]/)[0];
  return path !== "/welcome" && !path.startsWith("/welcome/");
}
