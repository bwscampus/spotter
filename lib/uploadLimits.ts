// The upload engine's limits, for the server and for the browser, which turns
// away what's too big before it's sent.

/** Jed: "20 MB, 10 files" (BUILD_PROGRESS, Upload limits). */
export const MAX_FILES = 10;
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
/**
 * Every file in one upload together (Jed, Dec 1: "Cap at 90 MB total").
 * Cloudflare refuses a request over 100 MB, and the server has 500 MB of
 * memory for the copies a read makes.
 */
export const MAX_TOTAL_BYTES = 90 * 1024 * 1024;
/** Pasted text, in characters. */
export const MAX_TEXT_CHARS = 50_000;
/** The whole request: the files at their total, the pasted text (up to 4 bytes a character) and the multipart framing. */
export const MAX_BODY_BYTES = MAX_TOTAL_BYTES + 4 * MAX_TEXT_CHARS + 64 * 1024;

export const TOO_MANY_FILES = `Upload up to ${MAX_FILES} files at a time.`;
export const TOO_BIG_TOGETHER = "That's more than we can read at once. Upload up to 90 MB at a time, and 20 MB a file.";
export const TEXT_TOO_LONG = "That's too much text to paste at once. Upload it as a file instead.";
