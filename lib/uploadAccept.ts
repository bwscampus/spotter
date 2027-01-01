import type { SourceType } from "./upload/types";

// =============================================================================
// The file types StatCast takes: the one list the file pickers are made from.
// It names every type the server knows (lib/upload/detect.ts), so a picker can't offer
// what the server turns away, or leave out what it reads.
// =============================================================================

const FILES: Record<SourceType, { extensions: string[]; mime: string[] }> = {
  pdf: { extensions: [".pdf"], mime: ["application/pdf"] },
  jpeg: { extensions: [".jpg", ".jpeg"], mime: ["image/jpeg"] },
  png: { extensions: [".png"], mime: ["image/png"] },
  webp: { extensions: [".webp"], mime: ["image/webp"] },
  heic: { extensions: [".heic", ".heif"], mime: ["image/heic", "image/heif"] },
  gif: { extensions: [".gif"], mime: ["image/gif"] },
  tiff: { extensions: [".tif", ".tiff"], mime: ["image/tiff"] },
  avif: { extensions: [".avif"], mime: ["image/avif"] },
  xlsx: { extensions: [".xlsx", ".xlsm"], mime: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"] },
  docx: { extensions: [".docx"], mime: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"] },
  doc: { extensions: [".doc"], mime: ["application/msword"] },
  csv: { extensions: [".csv", ".tsv"], mime: ["text/csv", "text/tab-separated-values"] },
  text: { extensions: [".txt", ".rtf"], mime: ["text/plain", "application/rtf"] },
};

const accept = (types: readonly SourceType[]) => [...types.flatMap((type) => FILES[type].extensions), ...types.flatMap((type) => FILES[type].mime)].join(",");

/** A roster, stats or a schedule. */
export const UPLOAD_ACCEPT = accept(Object.keys(FILES) as SourceType[]);

/** An old board is something drawn: pictures and PDFs only. */
export const BOARD_TYPES: readonly SourceType[] = ["pdf", "jpeg", "png", "webp", "heic", "gif", "tiff", "avif"];
export const BOARD_ACCEPT = accept(BOARD_TYPES);
