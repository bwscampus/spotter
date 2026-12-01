import type { CourtTemplate, FootballTemplate, TemplateId } from "@/lib/board/types";
import type { AnnouncerRole } from "@/lib/onboarding/about";
import { OFFERED_SPORTS, type Sport } from "@/lib/rosters/types";

// =============================================================================
// What an account chooses in setup (docs/SPEC.md section 3, design: O-Flow):
// what to call them and which board they get by default. Pure, and shared by
// the setup pages, the route that saves, the live board and the tests. The
// database checks the same lists (db/migrations/0037_setup_choices.sql).
// =============================================================================

/** The five sports that can be picked at launch (docs/SPEC.md section 1), in the order the page lists them. */
export const SETUP_SPORTS = OFFERED_SPORTS;
export type SetupSport = (typeof SETUP_SPORTS)[number];

/** Sports that are "coming soon". Tapping one is saved, so we know what to build next. */
export const SOON_SPORTS = ["soccer", "softball", "lacrosse", "water_polo"] as const satisfies readonly Sport[];

export const SETUP_SPORT_LABELS: Record<SetupSport | (typeof SOON_SPORTS)[number], string> = {
  football: "Football",
  basketball: "Basketball",
  ice_hockey: "Ice hockey",
  volleyball: "Volleyball",
  baseball: "Baseball",
  soccer: "Soccer",
  softball: "Softball",
  lacrosse: "Lacrosse",
  water_polo: "Water polo",
};

/** What "Your setup" says a picked sport gets. */
export const SPORT_BOARDS: Record<SetupSport, string> = {
  football: "Boards: F1 Position boxes, F2 Formation, F3 Number order.",
  basketball: "Boards: B1 Number lookup, B2 Starters first, B3 Compact grid.",
  ice_hockey: "Board: the number lookup, both teams by number.",
  volleyball: "Board: the number lookup, both teams by number.",
  baseball: "Board: the number lookup, both teams by number.",
};

/** The kinds of announcing, as the setup page words them (docs/SPEC.md: spell it "color"). */
export const SEAT_LABELS: Record<AnnouncerRole, string> = {
  public_address: "PA",
  tv_pbp: "TV play-by-play",
  tv_color: "TV color",
  radio_pbp: "Radio play-by-play",
  radio_color: "Radio color",
};

/** What the player boxes will show, for the seats picked. */
export function seatNote(roles: readonly AnnouncerRole[]): string {
  if (roles.length === 0) return "Pick your seat and we'll set what each box shows.";
  if (roles.every((role) => role === "public_address")) return "PA only: boxes show number, name and pronunciation. Stats stay tucked away.";
  return "Boxes open to pronunciation, stats and a storyline.";
}

export interface TemplateChoice {
  code: TemplateId;
  name: string;
  what: string;
}

/** The templates that can be chosen, the default first. */
export const TEMPLATE_CHOICES: { football: readonly TemplateChoice[]; basketball: readonly TemplateChoice[] } = {
  football: [
    { code: "F1", name: "Position boxes", what: "Grouped by position, starters filled, backups as chips. What most announcers build by hand." },
    { code: "F2", name: "Formation", what: "Boxes sit where players line up, offense facing the defense." },
    { code: "F3", name: "Number order", what: "Every player by jersey number. Fastest when you only catch a number." },
  ],
  basketball: [
    { code: "B1", name: "Number lookup", what: "Both rosters by number, big blocks. Best for fast substitutions." },
    { code: "B2", name: "Starters first", what: "The five on the floor get the big boxes. The bench sits below." },
    { code: "B3", name: "Compact grid", what: "Both teams on one tight grid for small laptop screens." },
  ],
};

export type TemplateSport = keyof typeof TEMPLATE_CHOICES;

export const isFootballTemplate = (value: unknown): value is FootballTemplate => value === "F1" || value === "F2" || value === "F3";
export const isCourtTemplate = (value: unknown): value is CourtTemplate => value === "B1" || value === "B2" || value === "B3";

/** An account's own board choices. A null template means the sport's default. */
export interface BoardChoices {
  displayName: string | null;
  footballTemplate: FootballTemplate | null;
  basketballTemplate: CourtTemplate | null;
  homeSide: "left" | "right";
}

export const DEFAULT_CHOICES: BoardChoices = { displayName: null, footballTemplate: null, basketballTemplate: null, homeSide: "right" };

/** The sports among those picked that have templates to choose from. With neither, there is nothing to choose. */
export function templateSports(sports: readonly string[]): TemplateSport[] {
  return (["football", "basketball"] as const).filter((sport) => sports.includes(sport));
}

/** The template an account's board uses for a game of this sport, or null for the sport's own default. */
export function templateForSport(choices: Pick<BoardChoices, "footballTemplate" | "basketballTemplate">, sport: string | null): TemplateId | null {
  if (sport === "football") return choices.footballTemplate;
  if (sport === "basketball") return choices.basketballTemplate;
  return null;
}

export const MAX_DISPLAY_NAME = 60;

/** A name as it is kept: trimmed, one space between words, or null when there is nothing left or it is too long. */
export function cleanDisplayName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.normalize("NFC").replace(/\s+/g, " ").trim();
  return name.length >= 1 && name.length <= MAX_DISPLAY_NAME ? name : null;
}

/** What to call someone: their own answer, else the first word of the name their sign-in gave, else nothing. */
export function nameToUse(displayName: string | null, accountName: string | null): string | null {
  return displayName ?? (accountName?.trim().split(/\s+/)[0] || null);
}

/** What the profile route accepts. Every key is optional; only the keys sent are changed. */
export interface ProfileChange {
  display_name?: string | null;
  football_template?: FootballTemplate;
  basketball_template?: CourtTemplate;
  court_home_side?: "left" | "right";
}

const PROFILE_KEYS = ["display_name", "football_template", "basketball_template", "court_home_side"];

/** Reads a request body. Null when anything in it is not one of the allowed keys and values. */
export function readProfileChange(body: unknown): ProfileChange | null {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
  const raw = body as Record<string, unknown>;
  const keys = Object.keys(raw);
  if (keys.length === 0 || keys.some((key) => !PROFILE_KEYS.includes(key))) return null;
  const change: ProfileChange = {};
  if ("display_name" in raw) {
    // An empty box means "use the name my sign-in gave".
    if (raw.display_name === null || raw.display_name === "") change.display_name = null;
    else {
      const name = cleanDisplayName(raw.display_name);
      if (name === null) return null;
      change.display_name = name;
    }
  }
  if ("football_template" in raw) {
    if (!isFootballTemplate(raw.football_template)) return null;
    change.football_template = raw.football_template;
  }
  if ("basketball_template" in raw) {
    if (!isCourtTemplate(raw.basketball_template)) return null;
    change.basketball_template = raw.basketball_template;
  }
  if ("court_home_side" in raw) {
    if (raw.court_home_side !== "left" && raw.court_home_side !== "right") return null;
    change.court_home_side = raw.court_home_side;
  }
  return change;
}
