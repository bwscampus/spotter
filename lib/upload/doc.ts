import { withoutEmptyEnd } from "./row";

// =============================================================================
// An old Word file's text (.doc, Word 97 to 2003; Jed, Dec 30: Word files work
// anywhere a roster can be uploaded). Written here, not taken from npm: the one
// package that reads .doc follows a damaged file's sector chain in circles and
// would hang the server. Every walk below stops at the file's own size, and
// anything out of place throws, which is "that file is damaged" to the person.
//
// The file is a small file system (sectors, a table of which follows which, a
// directory). "WordDocument" holds the characters and "0Table" or "1Table" says
// where each run of them is. Layout: Microsoft's MS-CFB and MS-DOC.
// =============================================================================

const END = 0xfffffffa; // This and above are marks (free, end of chain), not sectors.
const MAX_TEXT_CHARS = 2_000_000;

export class LockedDocError extends Error {}

/** The named streams of an old Office file. */
function streamsOf(file: Buffer): (name: string) => Buffer {
  const size = 1 << file.readUInt16LE(30);
  const miniSize = 1 << file.readUInt16LE(32);
  if (size !== 512 && size !== 4096) throw new Error("sector size");
  if (miniSize !== 64) throw new Error("mini sector size");
  const sectors = Math.ceil(file.length / size);
  const sector = (id: number) => {
    if (id >= sectors) throw new Error("sector");
    return file.subarray((id + 1) * size, (id + 2) * size);
  };

  // Which sectors hold the "what follows what" table: the first 109 in the header, the rest in a chain of their own.
  const tableSectors: number[] = [];
  for (let i = 0; i < 109; i++) tableSectors.push(file.readUInt32LE(76 + i * 4));
  let more = file.readUInt32LE(68);
  for (let seen = 0; more < END; seen++) {
    if (seen > sectors) throw new Error("circle");
    const list = sector(more);
    for (let at = 0; at < size - 4; at += 4) if (list.readUInt32LE(at) < END) tableSectors.push(list.readUInt32LE(at));
    if (tableSectors.length > sectors + 109) throw new Error("table");
    more = list.readUInt32LE(size - 4);
  }
  const table = (parts: Buffer[]) => {
    const all = Buffer.concat(parts);
    return (id: number) => (id * 4 + 4 <= all.length ? all.readUInt32LE(id * 4) : END);
  };
  const follow = (first: number, next: (id: number) => number, most: number) => {
    const chain: number[] = [];
    for (let id = first; id < END; id = next(id)) {
      if (chain.length > most) throw new Error("circle");
      chain.push(id);
    }
    return chain;
  };
  const next = table(tableSectors.filter((id) => id < END).map(sector));
  const read = (first: number) => Buffer.concat(follow(first, next, sectors).map(sector));

  const directory = read(file.readUInt32LE(48));
  const entries = new Map<string, { first: number; length: number }>();
  let small: Buffer | null = null;
  for (let at = 0; at + 128 <= directory.length; at += 128) {
    const letters = Math.min(directory.readUInt16LE(at + 64), 64);
    const kind = directory[at + 66];
    const entry = { first: directory.readUInt32LE(at + 116), length: directory.readUInt32LE(at + 120) };
    if (kind === 5) small ??= read(entry.first);
    else if (kind === 2 && letters > 2) entries.set(directory.toString("utf16le", at, at + letters - 2), entry);
  }
  // Streams under 4 KB are packed in 64-byte pieces inside the root's own stream.
  const packed = small ?? Buffer.alloc(0);
  const nextSmall = table([read(file.readUInt32LE(60))]);
  return (name) => {
    const entry = entries.get(name);
    if (!entry) throw new Error("no stream");
    const all =
      entry.length < 4096
        ? Buffer.concat(follow(entry.first, nextSmall, packed.length / 64).map((id) => packed.subarray(id * 64, id * 64 + 64)))
        : read(entry.first);
    return all.subarray(0, entry.length);
  };
}

/** Where a table row ends: the same mark ends a cell and a row, and only the paragraph's settings tell them apart. */
function rowEnds(doc: Buffer, table: Buffer): (at: number) => boolean {
  const start = doc.readUInt32LE(0x102);
  const pages = Math.max(0, Math.floor((doc.readUInt32LE(0x106) - 4) / 8));
  if (pages > doc.length / 512) throw new Error("pages");
  const ends: [number, number][] = [];
  for (let i = 0; i < pages; i++) {
    const at = (table.readUInt32LE(start + (pages + 1) * 4 + i * 4) & 0x3fffff) * 512;
    const page = doc.subarray(at, at + 512);
    if (page.length < 512) continue;
    const count = page[511];
    for (let p = 0; p < count && (count + 1) * 4 + p * 13 < 511; p++) {
      const offset = page[(count + 1) * 4 + p * 13] * 2;
      if (offset === 0) continue;
      const settings = page[offset] ? page.subarray(offset + 1, offset + page[offset] * 2) : page.subarray(offset + 2, offset + 2 + page[offset + 1] * 2);
      // sprmPFTtp, "this paragraph ends a table row", switched on.
      if (settings.includes(Buffer.from([0x17, 0x24, 0x01]))) ends.push([page.readUInt32LE(p * 4), page.readUInt32LE(p * 4 + 4)]);
    }
  }
  ends.sort((a, b) => a[0] - b[0]);
  return (at) => {
    let [low, high] = [0, ends.length - 1];
    while (low <= high) {
      const middle = (low + high) >> 1;
      if (at < ends[middle][0]) high = middle - 1;
      else if (at >= ends[middle][1]) low = middle + 1;
      else return true;
    }
    return false;
  };
}

/** A paragraph a line; a table row one "a | b | c" line, as in a .docx (word.ts). */
export function docText(bytes: Uint8Array): string {
  const stream = streamsOf(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
  const doc = stream("WordDocument");
  if (doc.readUInt16LE(0) !== 0xa5ec) throw new Error("not Word 97");
  const flags = doc.readUInt16LE(0x0a);
  if (flags & 0x0100) throw new LockedDocError();
  const table = stream(flags & 0x0200 ? "1Table" : "0Table");
  const isRowEnd = rowEnds(doc, table);

  // The list of pieces: each a run of characters and where it is.
  let at = doc.readUInt32LE(0x1a2);
  const stop = at + doc.readUInt32LE(0x1a6);
  while (at < stop && table[at] === 1) at += 3 + table.readUInt16LE(at + 1);
  if (table[at] !== 2) throw new Error("no pieces");
  const pieces = Math.floor((table.readUInt32LE(at + 1) - 4) / 12);
  const list = at + 5;
  let text = "";
  for (let i = 0; i < pieces; i++) {
    const count = table.readUInt32LE(list + (i + 1) * 4) - table.readUInt32LE(list + i * 4);
    if (count < 0 || text.length + count > MAX_TEXT_CHARS) throw new Error("piece");
    const where = table.readUInt32LE(list + (pieces + 1) * 4 + i * 8 + 2);
    // One byte a character (Windows-1252) or two (UTF-16).
    const narrow = (where & 0x40000000) !== 0;
    const from = narrow ? (where & 0x3fffffff) / 2 : where;
    const wide = narrow ? 1 : 2;
    const run = doc.subarray(from, from + count * wide);
    const letters = narrow ? new TextDecoder("windows-1252").decode(run) : run.toString("utf16le");
    for (let k = 0; k < letters.length; k++) text += letters[k] === "\x07" && isRowEnd(from + k * wide) ? "\x06" : letters[k];
  }

  // The page's text, then footnotes, headers, comments, endnotes and text boxes, in that order. The header leads: the team's name is often there.
  const lengths = [0x4c, 0x50, 0x54, 0x5c, 0x60, 0x64].map((field) => doc.readUInt32LE(field));
  const part = (which: number) => {
    const start = lengths.slice(0, which).reduce((sum, length) => sum + length, 0);
    return text.slice(start, start + lengths[which]);
  };
  return [...new Set(lines(part(2))), ...lines(part(0)), ...lines(part(5))].join("\n");
}

function lines(text: string): string[] {
  return (
    text
      // A field ("PAGE", a link) is its code, a divider and what it shows: only what it shows is kept.
      .replace(/\x13[^\x13-\x15]*\x14|\x13[^\x13-\x15]*\x15|\x15/g, "")
      .replace(/\x1e/g, "-")
      // A paragraph's end inside a cell is a space: the row goes on.
      .split(/\x06/)
      .flatMap((chunk) => {
        const cell = chunk.lastIndexOf("\x07");
        if (cell < 0) return chunk.split(/[\r\n\v\f]/);
        // Whatever stood before the row's first cell is its own lines.
        const first = chunk.indexOf("\x07");
        const before = chunk.slice(0, first).split(/[\r\f]/);
        const row = [before.pop() ?? "", ...chunk.slice(first + 1).split("\x07")];
        return [...before.flatMap((line) => line.split(/[\n\v]/)), row.map((value) => value.replace(/[\r\n\v\f]+/g, " ").trim()).join(" | ")];
      })
      .map((line) =>
        withoutEmptyEnd(
          line
            .replace(/\t/g, " | ")
            // Marks for pictures, notes and soft hyphens.
            .replace(/[\x00-\x08\x0e-\x1f]/g, "")
            .replace(/\s+/g, " "),
        ).trim(),
      )
      .filter((line) => line !== "")
  );
}
