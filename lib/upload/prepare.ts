import { zipSync } from "fflate";
import convertHeic from "heic-convert";
import readExcelFile from "read-excel-file/node";
import sharp from "sharp";
import { imagePart, pdfPart, textPart, type ContentPart } from "@/lib/ai/openrouter";
import { decodeText } from "./detect";
import { docText, LockedDocError } from "./doc";
import { withoutEmptyEnd } from "./row";
import type { SourceType } from "./types";
import { wordPictures, wordText } from "./word";
import { openParts, zipParts } from "./zip";

// =============================================================================
// Turns one file into what the model reads, all in memory (TECH_RULES 3):
// nothing here touches the disk. A PDF goes as itself, because a stats
// table's meaning is in its columns (LEGACY_NOTES: stats PDFs always went as
// the document). Photos are turned upright and shrunk, since Claude takes
// images up to about 5 MB and reads them no better past 2000 px. A
// spreadsheet becomes "a | b | c" rows, sheet by sheet, every cell as text,
// and so do a Word file's tables, with its paragraphs as lines.
// =============================================================================

/** Longest side of an image sent to the model. */
export const MAX_IMAGE_SIDE = 2000;

/**
 * The most text a file (CSV, text or spreadsheet) may give the model: about
 * 50,000 tokens. A season's stats workbook is well under it; a file far past
 * it would cost dollars or overflow the model, so it's refused instead.
 */
export const MAX_FILE_TEXT_CHARS = 200_000;

type PrepareCode = "unreadable_file" | "file_too_long" | "locked_file";

export class PrepareError extends Error {
  readonly code: PrepareCode;
  constructor(code: PrepareCode = "unreadable_file") {
    super(code);
    this.name = "PrepareError";
    this.code = code;
  }
}

/** The same bytes as a Buffer, without copying them: a 20 MB file shouldn't take 40. */
const asBuffer = (bytes: Uint8Array) => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);

function capped(text: string): ContentPart[] {
  if (text.length > MAX_FILE_TEXT_CHARS) throw new PrepareError("file_too_long");
  return [textPart(text)];
}

export async function prepare(bytes: Uint8Array, type: SourceType): Promise<ContentPart[]> {
  try {
    switch (type) {
      case "pdf":
        return [pdfPart(asBuffer(bytes).toString("base64"))];
      case "jpeg":
      case "png":
      case "webp":
      case "gif":
      case "tiff":
      case "avif":
        return [await photo(asBuffer(bytes))];
      case "heic": {
        const jpeg = await convertHeic({ buffer: bytes, format: "JPEG", quality: 0.92 });
        return [await photo(asBuffer(jpeg))];
      }
      case "xlsx":
        return capped(await spreadsheetText(asBuffer(bytes)));
      case "docx": {
        const text = wordText(bytes);
        // One it can't draw (a chart, a damaged picture) is left out, not the whole file.
        const pictures = await Promise.all(wordPictures(bytes, text).map((picture) => photo(asBuffer(picture)).catch(() => null)));
        return [...capped(text), ...pictures.filter((part) => part !== null)];
      }
      case "doc":
        return capped(docText(bytes));
      case "csv":
      case "text": {
        const text = decodeText(bytes);
        if (text === null) throw new PrepareError();
        return capped(withoutPictures(text));
      }
    }
  } catch (error) {
    if (error instanceof LockedDocError) throw new PrepareError("locked_file");
    throw error instanceof PrepareError ? error : new PrepareError();
  }
}

/**
 * Rich text (.rtf) and saved web pages write their pictures out as letters and numbers: thousands of lines that say
 * nothing. Only runs with no space in them, so a block of stats is never taken for one, and in bites: a pattern that
 * takes a picture whole runs out of room on a big one.
 */
const withoutPictures = (text: string) => text.replace(/data:[\w/+.-]{1,100};base64,|[0-9a-f]{40,4000}|[\w+/=]{76,4000}/gi, "");

const photo = async (image: Buffer): Promise<ContentPart> => imagePart("image/jpeg", (await shrink(image)).toString("base64"));

async function shrink(image: Buffer): Promise<Buffer> {
  return (
    sharp(image, { failOn: "error" })
      .rotate()
      .resize({ width: MAX_IMAGE_SIDE, height: MAX_IMAGE_SIDE, fit: "inside", withoutEnlargement: true })
      // A see-through background turns white, not JPEG's default black, so dark text stays readable.
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 88 })
      .toBuffer()
  );
}

/** A workbook unzipped. A season of box scores is a few MB. */
const MAX_WORKBOOK_BYTES = 60 * 1024 * 1024;

/** Every sheet as "=== sheet: Name ===" and then one "a | b | c" line per row. Never given a path: only the bytes. */
export async function spreadsheetText(workbook: Buffer): Promise<string> {
  // The reader opens everything in the file, so it's given only the parts that hold cells, already opened up to a size.
  const cells = zipParts(workbook).filter(({ name }) => /\.(xml|rels)$/i.test(name));
  const sheets = await readExcelFile(Buffer.from(zipSync(openParts(workbook, cells, MAX_WORKBOOK_BYTES), { level: 0 })));
  const parts: string[] = [];
  for (const { sheet, data } of sheets) {
    const rows = data.map((row) => withoutEmptyEnd(row.map(cellText).join(" | "))).filter((line) => line.replace(/[\s|]/g, "") !== "");
    if (rows.length === 0) continue;
    parts.push(`=== sheet: ${sheet} ===`, ...rows);
  }
  return parts.join("\n");
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? "" : value.toISOString().slice(0, 10);
  return String(value).replace(/\s+/g, " ").trim();
}
