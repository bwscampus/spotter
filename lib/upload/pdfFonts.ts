import { inflateSync } from "node:zlib";

// =============================================================================
// The typefaces a PDF names, as a hint for reading an uploaded board's look
// (Jed, Dec 7: keep the fonts). Only font names come out: never the file's
// text. In memory (TECH_RULES 3), and bounded: a hostile PDF can't make it
// inflate more than a little.
// =============================================================================

const MAX_STREAMS = 40;
const MAX_INFLATED = 512 * 1024;
const MAX_FONTS = 12;

/** "ArchivoBlack-Regular, Verdana-Bold": the fonts' own names, without the subset prefix. */
export function pdfFonts(bytes: Uint8Array): string[] {
  const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const found = new Set<string>();
  const scan = (text: string) => {
    for (const match of text.matchAll(/\/(?:BaseFont|FontName)\s*\/(?:[A-Z]{6}\+)?([A-Za-z0-9,_-]{2,40})/g)) found.add(match[1]);
  };
  scan(buffer.toString("latin1"));
  // Newer PDFs keep those names in compressed object streams.
  let at = 0;
  for (let n = 0; n < MAX_STREAMS && found.size < MAX_FONTS; n++) {
    const object = buffer.indexOf("/ObjStm", at);
    if (object < 0) break;
    const start = buffer.indexOf("stream", object);
    if (start < 0) break;
    let from = start + "stream".length;
    if (buffer[from] === 0x0d) from++;
    if (buffer[from] === 0x0a) from++;
    const end = buffer.indexOf("endstream", from);
    at = end < 0 ? buffer.length : end;
    try {
      scan(inflateSync(buffer.subarray(from, at), { maxOutputLength: MAX_INFLATED }).toString("latin1"));
    } catch {
      // Not deflate, or too big: no hint from it.
    }
  }
  return [...found].slice(0, MAX_FONTS);
}
