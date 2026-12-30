import type { RefusedFormat, SourceType } from "./types";

// =============================================================================
// What a file is, from its first bytes. The name and the browser's MIME type
// are never trusted (or kept). CSV and plain text have no signature: they are
// text in UTF-8, UTF-16 or Windows-1252 (decodeText), told apart by commas.
// A file that isn't taken is named when it can be, so the person hears what it
// is and what to do instead (lib/uploadWhy.ts).
// =============================================================================

export type Detected =
  { type: SourceType } | { type: null; code: "unsupported_type" | "locked_file"; /** What it is, when that's known. */ format: RefusedFormat | null };

const startsWith = (bytes: Uint8Array, signature: number[], at = 0) => signature.every((byte, i) => bytes[at + i] === byte);
const ascii = (bytes: Uint8Array, from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));

/** HEIC/HEIF brands an iPhone writes ("mif1" and "msf1" are the general HEIF ones). */
const HEIF_BRANDS = new Set(["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"]);
const AVIF_BRANDS = new Set(["avif", "avis"]);

const refused = (format: RefusedFormat | null): Detected => ({ type: null, code: "unsupported_type", format });

export function detectFile(bytes: Uint8Array): Detected {
  if (bytes.length === 0) return refused(null);
  // A PDF may have a few stray bytes before its mark (some mail servers add them); readers look in the first 1,024.
  if (ascii(bytes, 0, 1024).includes("%PDF-")) return { type: "pdf" };
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return { type: "jpeg" };
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { type: "png" };
  if (ascii(bytes, 0, 4) === "RIFF") return ascii(bytes, 8, 12) === "WEBP" ? { type: "webp" } : refused("media");
  if (ascii(bytes, 0, 4) === "GIF8") return { type: "gif" };
  if (startsWith(bytes, [0x49, 0x49, 0x2a, 0]) || startsWith(bytes, [0x4d, 0x4d, 0, 0x2a])) return { type: "tiff" };
  if (ascii(bytes, 4, 8) === "ftyp") {
    const brand = ascii(bytes, 8, 12);
    return HEIF_BRANDS.has(brand) ? { type: "heic" } : AVIF_BRANDS.has(brand) ? { type: "avif" } : refused("media");
  }
  if (ascii(bytes, 0, 3) === "ID3") return refused("media");
  if (ascii(bytes, 0, 2) === "BM" && startsWith(bytes, [0, 0, 0, 0], 6)) return refused("bmp");
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]) || startsWith(bytes, [0x50, 0x4b, 0x05, 0x06])) return zipped(bytes);
  if (startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0])) return oldOffice(bytes);
  return detectText(bytes);
}

/** The type, or null when the file isn't taken. */
export const detectType = (bytes: Uint8Array): SourceType | null => detectFile(bytes).type;

/** The part names are stored uncompressed in the zip's headers. */
function holds(bytes: Uint8Array, part: string, encoding: "latin1" | "utf16le" = "latin1"): boolean {
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).includes(Buffer.from(part, encoding));
}

/** A zip: an .xlsx, a Word .docx or something else by the parts it holds. */
function zipped(bytes: Uint8Array): Detected {
  if (holds(bytes, "xl/workbook.xml")) return { type: "xlsx" };
  // Word on the web can call the page document2.xml.
  if (holds(bytes, "word/document")) return { type: "docx" };
  if (holds(bytes, "xl/workbook.bin")) return refused("xls");
  if (holds(bytes, "ppt/presentation")) return refused("powerpoint");
  if (holds(bytes, "META-INF/manifest.xml") && holds(bytes, "content.xml")) return refused("opendocument");
  if (holds(bytes, "Index/Document.iwa") || holds(bytes, "Index.zip")) return refused("apple");
  return refused("zip");
}

/** An Office file from before 2007, or a newer one with a password: its streams' names say which. */
function oldOffice(bytes: Uint8Array): Detected {
  const has = (stream: string) => holds(bytes, stream, "utf16le");
  if (has("EncryptedPackage")) return { type: null, code: "locked_file", format: null };
  if (has("WordDocument")) return { type: "doc" };
  if (has("PowerPoint Document")) return refused("powerpoint");
  if (has("__properties_version1.0")) return refused("email");
  if (has("Workbook") || has("Book")) return refused("xls");
  return refused(null);
}

/**
 * A text file's characters, or null when it isn't text. UTF-8 first; a UTF-16
 * file (Notepad's "Unicode", Excel's "Unicode Text") by its byte-order mark;
 * otherwise Windows-1252, which Excel on Windows writes CSVs in ("José").
 * Binary is refused: a NUL byte outside UTF-16, or control characters.
 */
export function decodeText(bytes: Uint8Array): string | null {
  let text: string;
  if ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff)) {
    text = new TextDecoder(bytes[0] === 0xff ? "utf-16le" : "utf-16be").decode(bytes);
  } else {
    if (bytes.includes(0)) return null;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      text = new TextDecoder("windows-1252").decode(bytes);
    }
  }
  return /[\u0000-\u0008\u000e-\u001f\u007f]/.test(text) ? null : text.replace(/^\ufeff/, "");
}

/** Text that only points at a file, or wraps one: the words in it aren't a roster. */
function textFormat(text: string): RefusedFormat | null {
  const start = text.slice(0, 4000).trimStart();
  if (/^\[InternetShortcut\]/i.test(start) || (/<plist\b/.test(start) && /<key>URL<\/key>/.test(start)) || /^\{[^]*"doc_id"\s*:/.test(start)) return "link";
  // A saved email whose files are inside it, as letters and numbers. One with only words in it reads as text.
  if (/^[\w-]+:/.test(start) && /^mime-version:/im.test(text) && /^content-transfer-encoding:\s*base64/im.test(text)) return "email";
  return null;
}

function detectText(bytes: Uint8Array): Detected {
  const text = decodeText(bytes);
  if (text === null) return refused(null);
  const format = textFormat(text);
  if (format) return refused(format);
  const lines = text
    .split(/\r?\n/)
    .filter((line) => line.trim() !== "")
    .slice(0, 20);
  if (lines.length >= 2) {
    const commas = lines.map((line) => (line.match(/,/g) ?? []).length);
    if (commas[0] > 0 && commas.every((count) => count > 0)) return { type: "csv" };
  }
  return { type: "text" };
}
