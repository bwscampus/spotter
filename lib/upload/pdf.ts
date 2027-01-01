/** Claude takes PDFs of up to 600 pages. */
const MAX_PAGES = 600;

/**
 * Why the AI service would turn a PDF down. Asked only once it has: many PDFs
 * with an owner's lock (no printing, no copying) read fine.
 */
export function whyPdfRefused(bytes: Uint8Array): "locked_file" | "file_too_long" | "unreadable_file" {
  const file = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (file.includes("/Encrypt")) return "locked_file";
  let pages = 0;
  for (const mark of ["/Type /Page", "/Type/Page"]) {
    for (let at = file.indexOf(mark); at >= 0; at = file.indexOf(mark, at + mark.length)) {
      // "/Pages" is the list of them, not one of them.
      if (file[at + mark.length] !== 0x73) pages++;
    }
  }
  return pages > MAX_PAGES ? "file_too_long" : "unreadable_file";
}
