import { MAX_PDF_BYTES } from "@/lib/rosters/extractErrors";

// =============================================================================
// TUNING: the upload's limits (Jed, Nov 30: 20 MB a file, 10 files at a time,
// read one after another). The 10-page cap and the $8-a-day spending cap stay
// where they are (lib/rosters/extractErrors.ts, migration 0017).
// =============================================================================

/** Files in one upload. */
export const MAX_FILES = 10;

/**
 * One file as it is picked. A PDF goes to the server as it is, so this is the
 * server's own PDF limit; a photo is shrunk in the browser to a few MB first,
 * and a spreadsheet is turned into text.
 */
export const MAX_FILE_BYTES = MAX_PDF_BYTES;

/** Room in a stats or schedule request for the team sent beside the file (lib/upload/sentTeam.ts). */
export const SENT_TEAM_BYTES = 128 * 1024;
