// =============================================================================
// The product's name, in one place (docs/SPEC.md: the name is not final until
// a USPTO check). Renaming the app is a change to this one line. The domain,
// URLs and download file names do not follow it (lib/ui/site.ts).
// =============================================================================

/** The app's name, on screen, in tab titles and in the emails it sends. */
export const APP_NAME = "StatCast";

/**
 * The bottom bar's social links (SPEC, Bottom Bar). Instagram came from Jed on
 * Dec 11, without the "?hl=en" language tail of the address he pasted. The bar
 * keeps the space whether or not there are any.
 */
export const SOCIAL_LINKS: readonly { label: string; href: string }[] = [{ label: "Instagram", href: "https://www.instagram.com/stat_cast/" }];
