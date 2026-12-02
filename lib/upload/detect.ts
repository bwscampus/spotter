import type { SourceType } from "./types";

// =============================================================================
// What a file is, from its first bytes. The name and the browser's MIME type
// are never trusted (or kept). CSV and plain text have no signature: they are
// anything that decodes as UTF-8 with no NUL bytes, told apart by commas.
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
  // A zip: an .xlsx when it holds the workbook part. The name is near the start of the central directory or a local header.
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) return isXlsx(bytes) ? "xlsx" : null;
  return detectText(bytes);
}

function isXlsx(bytes: Uint8Array): boolean {
  // The part names are stored uncompressed in the zip headers.
  const marker = new TextEncoder().encode("xl/workbook.xml");
  outer: for (let i = 0; i <= bytes.length - marker.length; i++) {
    for (let j = 0; j < marker.length; j++) if (bytes[i + j] !== marker[j]) continue outer;
    return true;
  }
  return false;
}

function detectText(bytes: Uint8Array): SourceType | null {
  if (bytes.includes(0)) return null;
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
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
