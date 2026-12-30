import type { SourceType } from "./types";

// =============================================================================
// What a file is, from its first bytes. The name and the browser's MIME type
// are never trusted (or kept). CSV and plain text have no signature: they are
// text in UTF-8, UTF-16 or Windows-1252 (decodeText), told apart by commas.
// =============================================================================

const startsWith = (bytes: Uint8Array, signature: number[], at = 0) => signature.every((byte, i) => bytes[at + i] === byte);
const ascii = (bytes: Uint8Array, from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));

/** HEIC/HEIF brands an iPhone writes ("mif1" and "msf1" are the general HEIF ones). */
const HEIF_BRANDS = new Set(["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"]);

export function detectType(bytes: Uint8Array): SourceType | null {
  if (bytes.length === 0) return null;
  if (ascii(bytes, 0, 5) === "%PDF-") return "pdf";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP") return "webp";
  if (ascii(bytes, 4, 8) === "ftyp" && HEIF_BRANDS.has(ascii(bytes, 8, 12))) return "heic";
  // A zip: an .xlsx or a Word .docx by the part it holds. The name is near the start of the central directory or a local header.
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) return holds(bytes, "xl/workbook.xml") ? "xlsx" : holds(bytes, "word/document.xml") ? "docx" : null;
  return detectText(bytes);
}

function holds(bytes: Uint8Array, part: string): boolean {
  // The part names are stored uncompressed in the zip headers.
  const marker = new TextEncoder().encode(part);
  outer: for (let i = 0; i <= bytes.length - marker.length; i++) {
    for (let j = 0; j < marker.length; j++) if (bytes[i + j] !== marker[j]) continue outer;
    return true;
  }
  return false;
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

function detectText(bytes: Uint8Array): SourceType | null {
  const text = decodeText(bytes);
  if (text === null) return null;
  const lines = text
    .split(/\r?\n/)
    .filter((line) => line.trim() !== "")
    .slice(0, 20);
  if (lines.length >= 2) {
    const commas = lines.map((line) => (line.match(/,/g) ?? []).length);
    if (commas[0] > 0 && commas.every((count) => count > 0)) return "csv";
  }
  return "text";
}
