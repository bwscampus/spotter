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

/** What Spotter does, in one sentence: the landing page and the link previews. */
export const TAGLINE =
  `${APP_NAME} puts a player's card on screen the moment a high school announcer says their name or cued jersey number.`;

/** The pages anyone can open, signed in or not. */
export const PUBLIC_PAGES = ["/", "/privacy", "/terms", "/contact"] as const;
