import convertHeic from "heic-convert";
import readExcelFile from "read-excel-file/node";
import sharp from "sharp";
import { imagePart, pdfPart, textPart, type ContentPart } from "@/lib/ai/openrouter";
import type { SourceType } from "./types";

// =============================================================================
// Turns one file into what the model reads, all in memory (TECH_RULES 3):
// nothing here touches the disk. A PDF goes as itself, because a stats
// table's meaning is in its columns (LEGACY_NOTES: stats PDFs always went as
// the document). Photos are turned upright and shrunk, since Claude takes
// images up to about 5 MB and reads them no better past 2000 px. A
// spreadsheet becomes "a | b | c" rows, sheet by sheet, every cell as text.
// =============================================================================

/** Longest side of an image sent to the model. */
export const MAX_IMAGE_SIDE = 2000;

export class PrepareError extends Error {
  constructor() {
    super("unreadable_file");
    this.name = "PrepareError";
  }
}

export async function prepare(bytes: Uint8Array, type: SourceType): Promise<ContentPart[]> {
  try {
    switch (type) {
      case "pdf":
        return [pdfPart(Buffer.from(bytes).toString("base64"))];
      case "jpeg":
      case "png":
      case "webp":
        return [imagePart("image/jpeg", (await shrink(Buffer.from(bytes))).toString("base64"))];
      case "heic": {
        const jpeg = await convertHeic({ buffer: bytes, format: "JPEG", quality: 0.92 });
        return [imagePart("image/jpeg", (await shrink(Buffer.from(jpeg))).toString("base64"))];
      }
      case "xlsx":
        return [textPart(await spreadsheetText(Buffer.from(bytes)))];
      case "csv":
      case "text":
        return [textPart(new TextDecoder().decode(bytes))];
    }
  } catch {
    throw new PrepareError();
  }
}

async function shrink(image: Buffer): Promise<Buffer> {
  return sharp(image, { failOn: "error" })
    .rotate()
    .resize({ width: MAX_IMAGE_SIDE, height: MAX_IMAGE_SIDE, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 88 })
    .toBuffer();
}

/** Every sheet as "=== sheet: Name ===" and then one "a | b | c" line per row. Never given a path: only the bytes. */
export async function spreadsheetText(workbook: Buffer): Promise<string> {
  const sheets = await readExcelFile(workbook);
  const parts: string[] = [];
  for (const { sheet, data } of sheets) {
    const rows = data
      .map((row) =>
        row
          .map(cellText)
          .join(" | ")
          .replace(/(\s\|\s)+$/, ""),
      )
      .filter((line) => line.replace(/[\s|]/g, "") !== "");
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
