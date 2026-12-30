import { strFromU8, unzipSync } from "fflate";

// =============================================================================
// A Word file's text (Jed, Dec 29: an announcer's rosters were .docx and were
// turned away). Only word/document.xml is opened, in memory, and only up to a
// size: a small zip can hold gigabytes. Paragraphs are lines; a table row is
// one "a | b | c" line, as a spreadsheet's is.
// =============================================================================

/** The document part unzipped. A long roster is well under 1 MB. */
const MAX_XML_BYTES = 20 * 1024 * 1024;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (text: string) =>
  text.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|(amp|lt|gt|quot|apos));/gi, (whole, dec?: string, hex?: string, name?: string) => {
    if (name) return ENTITIES[name.toLowerCase()];
    const code = dec ? Number(dec) : parseInt(hex!, 16);
    return code > 31 && code <= 0x10ffff ? String.fromCodePoint(code) : " ";
  });

export function wordText(bytes: Uint8Array): string {
  const part = unzipSync(bytes, {
    filter: ({ name, originalSize }) => {
      if (name !== "word/document.xml") return false;
      if (originalSize > MAX_XML_BYTES) throw new Error("too big");
      return true;
    },
  })["word/document.xml"];
  if (!part) throw new Error("no document");

  // A paragraph's tab stops are its settings, not tabs someone typed.
  const xml = strFromU8(part).replace(/<w:tabs>[^]*?<\/w:tabs>/g, "");

  const lines: string[] = [];
  let line = "";
  let cells = 0; // How many table cells deep: a paragraph's end inside one is a space, not a new line.
  let old = 0; // Inside a text box's second copy, kept for old versions of Word.
  const end = () => {
    const said = line
      .replace(/[^\S\n]+/g, " ")
      .replace(/^[ |]+$|( \|)+ ?$/g, "")
      .trim();
    if (said) lines.push(said);
    line = "";
  };
  // Tags and the text of w:t; anything else (deleted text, field codes) is passed over.
  for (const [, close, tag, rest, text] of xml.matchAll(/<(\/?)(w:t|w:tab|w:br|w:cr|w:p|w:tc|w:tr|mc:Fallback|w:noBreakHyphen)(\s[^>]*|\/)?>([^<]*)/g)) {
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
  return lines.join("\n");
}
