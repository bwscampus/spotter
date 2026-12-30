import { unzipSync } from "fflate";

// =============================================================================
// Opens parts of a zip (.docx and .xlsx are zips), in memory, up to a size: a
// small zip can hold gigabytes. The sizes are the zip's own, and a part that
// turns out bigger than its zip said is damaged (fflate throws).
// =============================================================================

export type ZipPart = { name: string; size: number };

/** What a zip says it holds, with nothing opened. */
export function zipParts(bytes: Uint8Array): ZipPart[] {
  const parts: ZipPart[] = [];
  unzipSync(bytes, { filter: ({ name, originalSize }) => (parts.push({ name, size: originalSize }), false) });
  return parts;
}

/** Those parts opened, by name. Throws when they come to more than `most` bytes together. */
export function openParts(bytes: Uint8Array, wanted: readonly ZipPart[], most: number): Record<string, Uint8Array> {
  if (wanted.reduce((sum, { size }) => sum + size, 0) > most) throw new Error("too big");
  // Each name once: a damaged list can name one part again and again.
  const names = new Map(wanted.map(({ name, size }) => [name, size]));
  return unzipSync(bytes, { filter: ({ name, originalSize }) => names.get(name) === originalSize && names.delete(name) });
}
