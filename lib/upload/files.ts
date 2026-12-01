import { isPlainText } from "@/lib/rosters/importFiles";
import { isWebPage } from "@/lib/rosters/webPage";
import { MAX_FILE_BYTES, MAX_FILES } from "./limits";

// =============================================================================
// The upload's first step (design: T-Upload, Drop): what each picked file is,
// what kind of sheet it probably holds, and whether it can be read at all.
// Pure, so the rules are tested without a browser.
// =============================================================================

/** What a file holds. Guessed from its name; the announcer can change it (Jed, Dec 1). */
export const FILE_KINDS = ["roster", "stats", "schedule"] as const;
export type FileKind = (typeof FILE_KINDS)[number];

export const KIND_LABELS: Record<FileKind, string> = { roster: "Roster", stats: "Stats", schedule: "Schedule" };

/** How a file is read: sent as it is (PDF), shrunk (photo), turned into text in the browser (the rest). */
export type FileFormat = "pdf" | "image" | "csv" | "xlsx" | "text";

/** What the drop zone accepts (docs/DESIGN_HANDOFF.md, T-Upload), plus the other files the old import read. */
export const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,.xlsx,.xls,.csv,.tsv,.txt,.md,.html,.htm,application/pdf,image/*,text/csv,text/plain";

const IMAGE = /\.(jpe?g|png|webp|hei[cf])$/i;

/** How this file is read, or null when it can't be. */
export function formatOf(file: { name: string; type: string }): FileFormat | null {
  const name = file.name.toLowerCase();
  if (file.type === "application/pdf" || name.endsWith(".pdf")) return "pdf";
  if (file.type.startsWith("image/") || IMAGE.test(name)) return "image";
  if (name.endsWith(".csv") || name.endsWith(".tsv") || file.type === "text/csv") return "csv";
  if (name.endsWith(".xlsx")) return "xlsx";
  if (isPlainText(file as File) || isWebPage(file)) return "text";
  return null;
}

/** The type tag in the file list: "PDF", "JPG", "XLSX". */
export function typeTag(name: string): string {
  const dot = name.lastIndexOf(".");
  const ext = dot === -1 ? "" : name.slice(dot + 1).toUpperCase();
  return ext === "JPEG" ? "JPG" : ext.slice(0, 5) || "FILE";
}

/** "412 KB", "2.1 MB". */
export function sizeLabel(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  const mb = bytes / (1024 * 1024);
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}

/**
 * What a file probably holds, from its name: "HP_stats.xlsx" is stats,
 * "Fall 2026 schedule.pdf" is a schedule. Anything else is a roster, the file
 * most people start with.
 */
export function guessKind(name: string): FileKind {
  const words = name.toLowerCase().replace(/\.[a-z0-9]+$/, "");
  if (/sched|results|calendar|fixtures/.test(words)) return "schedule";
  if (/stat|leaders|totals|season|box ?score/.test(words)) return "stats";
  return "roster";
}

/** One file waiting to be read. `id` keys it in the list and in what was read from it. */
export interface QueuedFile {
  id: string;
  kind: FileKind;
  /** The picked file, or pasted text. Lives only in this tab's memory. */
  source: { type: "file"; file: File } | { type: "paste"; text: string };
}

export function nameOf(item: QueuedFile): string {
  return item.source.type === "file" ? item.source.file.name : "Pasted table";
}

/** A problem with one file, said the way the design says it (T-Upload-Err-*). */
export interface FileProblem {
  fileId: string;
  head: string;
  body: string;
  /** What its button does. */
  action: "replace" | "remove";
}

/** "HP_film_notes.pdf is 46 MB." The limit is checked before anything is sent. */
export function tooBig(item: QueuedFile): FileProblem | null {
  if (item.source.type !== "file" || item.source.file.size <= MAX_FILE_BYTES) return null;
  const { file } = item.source;
  return {
    fileId: item.id,
    head: `${file.name} is ${sizeLabel(file.size)}.`,
    body: `The limit is ${MAX_FILE_BYTES / (1024 * 1024)} MB per file. Upload just the roster and stats pages, or compress the PDF.`,
    action: "remove",
  };
}

/** A file of a kind nothing here reads, such as a Word file or an old .xls. */
export function unsupported(item: QueuedFile): FileProblem | null {
  if (item.source.type !== "file" || formatOf(item.source.file) !== null) return null;
  const { name } = item.source.file;
  const oldExcel = name.toLowerCase().endsWith(".xls");
  return {
    fileId: item.id,
    head: `We can't open ${name}.`,
    body: oldExcel
      ? "That's an older Excel file. Save it as .xlsx or CSV and drop it again."
      : "Upload a PDF, a photo, a spreadsheet (.xlsx or CSV) or a text file. For a Word file, save it as a PDF.",
    action: "replace",
  };
}

/** "HP_stats.xlsx has nothing in it." */
export function emptyFile(name: string, fileId: string): FileProblem {
  return {
    fileId,
    head: `${name} has nothing in it.`,
    body: "The file opened, but there are no rows. Check that you exported the right sheet.",
    action: "replace",
  };
}

/** "We couldn't read HP_schedule.jpg." with the reader's own reason. */
export function unreadable(name: string, fileId: string, reason: string): FileProblem {
  return { fileId, head: `We couldn't read ${name}.`, body: reason, action: "replace" };
}

/** Adds picked files to the queue, up to MAX_FILES. Returns the new queue and how many didn't fit. */
export function addFiles(queue: readonly QueuedFile[], files: readonly File[], makeId: () => string): { queue: QueuedFile[]; leftOut: number } {
  const room = Math.max(0, MAX_FILES - queue.length);
  const taken = files.slice(0, room).map((file) => ({ id: makeId(), kind: guessKind(file.name), source: { type: "file" as const, file } }));
  return { queue: [...queue, ...taken], leftOut: files.length - taken.length };
}

/** The button: "Read 3 files". */
export function readLabel(count: number): string {
  return count === 0 ? "Read files" : `Read ${count} ${count === 1 ? "file" : "files"}`;
}

/** Rosters first, then stats (matched against them), then schedules. */
export function readingOrder(queue: readonly QueuedFile[]): QueuedFile[] {
  const rank: Record<FileKind, number> = { roster: 0, stats: 1, schedule: 2 };
  return [...queue].sort((a, b) => rank[a.kind] - rank[b.kind]);
}
