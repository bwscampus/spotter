import { APP_NAME } from "@/lib/brand";

export { APP_NAME };

// =============================================================================
// Who and where Spotter is, in one place, for the public pages, the header,
// the metadata and the notes that say how to reach a person.
// =============================================================================

/** The site's name: the app's (lib/brand.ts). The domain below stays as it is. */
export const SITE_NAME = APP_NAME;

export const SITE_URL = "https://thestatcast.com";

/** The one address for help, a wrong card, or deleting data. */
export const CONTACT_EMAIL = "thespottercommunications@gmail.com";

export const CONTACT_MAILTO = `mailto:${CONTACT_EMAIL}`;

/** What it does, in one sentence: the link previews and search results. */
export const TAGLINE = `${APP_NAME} turns rosters and stats into a spotting board with storylines, and opens a player's box the moment you say the name.`;

/** The home page's headline, also the title of its browser tab. */
export const HEADLINE = "Say the name. The stats are already up.";

/** The pages anyone can open, signed in or not. */
export const PUBLIC_PAGES = ["/", "/how-it-works", "/demo", "/privacy", "/terms", "/contact"] as const;
