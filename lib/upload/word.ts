import { strFromU8 } from "fflate";
import { withoutEmptyEnd } from "./row";
import { openParts, zipParts } from "./zip";

// =============================================================================
// A Word file's text (Jed, Dec 29: an announcer's rosters were .docx and were
// turned away). Only its page, its headers and, when no roster is typed there,
// its pictures are opened, in memory, and only up to a size: a small zip can
// hold gigabytes. Paragraphs are lines; a table row is one "a | b | c" line,
// as a spreadsheet's is.
// =============================================================================

/** The pages unzipped, all together, and the same again for the headers. A long roster is well under 1 MB. */
const MAX_XML_BYTES = 20 * 1024 * 1024;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (text: string) =>
  text.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|(amp|lt|gt|quot|apos));/gi, (whole, dec?: string, hex?: string, name?: string) => {
    if (name) return ENTITIES[name.toLowerCase()];
    const code = dec ? Number(dec) : parseInt(hex!, 16);
    return code > 31 && code <= 0x10ffff ? String.fromCodePoint(code) : " ";
  });

/** The page itself. Word on the web can name it document2.xml. */
const PAGE = /^word\/document\d*\.xml$/;
/** The top of each page, where the team's name often is. */
const HEADER = /^word\/header\d*\.xml$/;
const PICTURE = /^word\/media\/[^/]+\.(png|jpe?g|gif|tiff?|webp)$/i;
/** A page with this many lines that have a number in them has its roster typed out. */
const TYPED_LINES = 8;
const MAX_PICTURES = 4;
/** Each. */
const MAX_PICTURE_BYTES = 20 * 1024 * 1024;

const inOrder = (files: Record<string, Uint8Array>) =>
  Object.keys(files)
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
    .map((name) => files[name]);

export function wordText(bytes: Uint8Array): string {
  const parts = zipParts(bytes);
  const named = (name: RegExp) => parts.filter((part) => name.test(part.name));
  const pages = inOrder(openParts(bytes, named(PAGE), MAX_XML_BYTES));
  if (pages.length === 0) throw new Error("no document");
  // Headers too big to be headers are left out: the page is what matters.
  const headers = named(HEADER);
  const small = headers.reduce((sum, { size }) => sum + size, 0) <= MAX_XML_BYTES;
  // A header can be stored once for each kind of page: each line of it once.
  const header = [...new Set(small ? inOrder(openParts(bytes, headers, MAX_XML_BYTES)).flatMap(xmlLines) : [])];
  return [...header, ...pages.flatMap(xmlLines)].join("\n");
}

/**
 * The pictures in a Word file whose roster isn't typed out: a photo or a
 * screenshot of one pasted into the page. None when it is: then they're logos.
 */
export function wordPictures(bytes: Uint8Array, text: string): Uint8Array[] {
  if (text.split("\n").filter((line) => /\d/.test(line)).length >= TYPED_LINES) return [];
  // The largest few, in the page's own order. One too big to use is left out, not the whole file.
  const kept = zipParts(bytes)
    .filter(({ name, size }) => PICTURE.test(name) && size <= MAX_PICTURE_BYTES)
    .sort((a, b) => b.size - a.size)
    .slice(0, MAX_PICTURES);
  return inOrder(openParts(bytes, kept, MAX_PICTURES * MAX_PICTURE_BYTES));
}

/** Cut out by hand: a pattern looks for the end again from every start, which takes minutes when there are thousands and no end. */
function withoutTabStops(xml: string): string {
  const [start, ...rest] = xml.split("<w:tabs>");
  const after = rest.map((piece) => {
    const end = piece.indexOf("</w:tabs>");
    return end < 0 ? piece : piece.slice(end + "</w:tabs>".length);
  });
  return [start, ...after].join("");
}

function xmlLines(part: Uint8Array): string[] {
  // A paragraph's tab stops are its settings, not tabs someone typed.
  const xml = withoutTabStops(strFromU8(part));

  const lines: string[] = [];
  let line = "";
  let cells = 0; // How many table cells deep: a paragraph's end inside one is a space, not a new line.
  let old = 0; // Inside a text box's second copy, kept for old versions of Word.
  const end = () => {
    const said = withoutEmptyEnd(line.replace(/[^\S\n]+/g, " ")).trim();
    if (said) lines.push(said);
    line = "";
  };
  // Tags and the text of w:t; anything else (deleted text, field codes) is passed over.
  for (const [, close, tag, rest, text] of xml.matchAll(/<(\/?)(w:t|w:tab|w:br|w:cr|w:p|w:tc|w:tr|mc:Fallback|w:noBreakHyphen)(\s[^<>]*|\/)?>([^<]*)/g)) {
    const empty = rest?.endsWith("/") ?? false;
    if (tag === "mc:Fallback") {
      if (!empty) old = Math.max(0, old + (close ? -1 : 1));
    } else if (old > 0) continue;
    else if (tag === "w:t") line += close || empty ? "" : decode(text);
    else if (tag === "w:noBreakHyphen") line += "-";
    else if (tag === "w:tab") line += " | ";
    else if (tag === "w:tc" && !empty) {
      cells = Math.max(0, cells + (close ? -1 : 1));
      if (close) line += cells ? " " : " | ";
    } else if (tag === "w:br" || tag === "w:cr" || (tag === "w:p" && (close || empty))) {
      if (cells) line += " ";
      else end();
    } else if (tag === "w:tr" && close && !cells) end();
  }
  end();
  return lines;
}
