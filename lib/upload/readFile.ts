"use client";

import { sizeBucket } from "@/lib/analytics/events";
import { track } from "@/lib/analytics/track";
import { APP_NAME } from "@/lib/brand";
import { MAX_TEXT_CHARS } from "@/lib/rosters/extractErrors";
import { ImportProblem, pastedTextProblem, prepareImages, readTable } from "@/lib/rosters/importFiles";
import type { ExtractResponse, ImportFormat } from "@/lib/rosters/types";
import { isWebPage, webPageText } from "@/lib/rosters/webPage";
import { isScheduleExtractResponse, type ScheduleExtractResponse } from "@/lib/schedule/review";
import { isStatsExtractResponse, type StatsExtractResponse } from "@/lib/stats/types";
import { emptyFile, formatOf, nameOf, unreadable, type FileKind, type FileProblem, type QueuedFile } from "./files";
import { SENT_TEAM_FIELD, type SentTeam } from "./sentTeam";

// =============================================================================
// Reads one queued file (build phase 7b): turns it into what its route takes,
// sends it, and returns what came back, or the problem in the design's words.
//
// PRIVACY: the file is read in this tab's memory and sent once; nothing here
// keeps it, and analytics get the kind, format, size bucket and a code only.
// =============================================================================

const ENDPOINT: Record<FileKind, string> = {
  roster: "/api/rosters/extract",
  stats: "/api/stats/extract",
  schedule: "/api/schedule/extract",
};

export type ReadResult =
  | { ok: true; kind: "roster"; response: ExtractResponse }
  | { ok: true; kind: "stats"; response: StatsExtractResponse }
  | { ok: true; kind: "schedule"; response: ScheduleExtractResponse }
  | { ok: false; problem: FileProblem };

function isRosterResponse(body: unknown): body is ExtractResponse {
  return typeof body === "object" && body !== null && Array.isArray((body as { players?: unknown }).players);
}

/** The file as its route's form: the format, and the file, the shrunk image or the text. */
async function buildForm(item: QueuedFile): Promise<{ form: FormData; format: ImportFormat; bytes: number } | FileProblem> {
  const name = nameOf(item);
  const form = new FormData();
  const asText = (text: string, format: ImportFormat) => {
    form.set("format", format);
    form.set("text", text);
    return { form, format, bytes: text.length };
  };

  if (item.source.type === "paste") {
    const problem = pastedTextProblem(item.source.text, "table");
    if (problem) return unreadable(name, item.id, problem);
    return asText(item.source.text, "text");
  }

  const { file } = item.source;
  const format = formatOf(file);
  try {
    if (format === "pdf") {
      form.set("format", "pdf");
      form.append("file", file, `${item.kind}.pdf`);
      return { form, format, bytes: file.size };
    }
    if (format === "image") {
      const images = await prepareImages([file]);
      form.set("format", "image");
      images.forEach((image, index) => form.append("file", image, `${item.kind}-${index + 1}`));
      return { form, format, bytes: images.reduce((sum, image) => sum + image.size, 0) };
    }
    if (format === "csv" || format === "xlsx") {
      const { text } = await readTable(file, format);
      return asText(text, format);
    }
    if (format === "text") {
      const read = await file.text();
      const text = isWebPage(file) ? webPageText(read) : read;
      if (text.trim().length === 0) return emptyFile(name, item.id);
      if (text.length > MAX_TEXT_CHARS) {
        return unreadable(name, item.id, `It has more than ${MAX_TEXT_CHARS.toLocaleString("en-US")} characters. Keep just the table you need.`);
      }
      return asText(text, "text");
    }
  } catch (problem) {
    const message = problem instanceof ImportProblem ? problem.message : "The file couldn't be opened.";
    // "That spreadsheet is empty." is the design's "has nothing in it".
    return /empty/i.test(message) ? emptyFile(name, item.id) : unreadable(name, item.id, message);
  }
  return unreadable(name, item.id, "Upload a PDF, a photo, a spreadsheet or a text file.");
}

/**
 * Reads one file. `team` goes with a stats sheet or a schedule: the roster
 * being uploaded, so the reader spells names its way (lib/upload/sentTeam.ts).
 */
export async function readOne(item: QueuedFile, team: SentTeam, today: string, signal: AbortSignal): Promise<ReadResult> {
  const name = nameOf(item);
  const built = await buildForm(item);
  if ("fileId" in built) return { ok: false, problem: built };
  const { form, format, bytes } = built;
  if (item.kind !== "roster") form.set(SENT_TEAM_FIELD, JSON.stringify(team));
  if (item.kind === "schedule") form.set("today", today);

  track("prep.import_started", { kind: item.kind, format, size_bucket: sizeBucket(bytes) });
  const started = performance.now();
  const finished = (props: Record<string, string | number | boolean>) =>
    track("prep.import_finished", { kind: item.kind, format, ms: Math.round(performance.now() - started), ...props });

  let response: Response;
  try {
    response = await fetch(ENDPOINT[item.kind], { method: "POST", body: form, signal });
  } catch {
    if (signal.aborted) return { ok: false, problem: unreadable(name, item.id, "Reading was cancelled.") };
    finished({ ok: false, fail_code: "network" });
    return { ok: false, problem: unreadable(name, item.id, `Couldn't reach ${APP_NAME}. Check the connection and try again.`) };
  }
  const body = (await response.json().catch(() => null)) as unknown;

  if (response.ok && item.kind === "roster" && isRosterResponse(body)) {
    finished({ ok: true, players: body.players.length });
    return { ok: true, kind: "roster", response: body };
  }
  if (response.ok && item.kind === "stats" && isStatsExtractResponse(body)) {
    finished({ ok: true, rows: body.blocks.length });
    return { ok: true, kind: "stats", response: body };
  }
  if (response.ok && item.kind === "schedule" && isScheduleExtractResponse(body)) {
    finished({ ok: true, games: body.games.length });
    return { ok: true, kind: "schedule", response: body };
  }

  const failure = (body ?? {}) as { error?: unknown; code?: unknown };
  const code = typeof failure.code === "string" ? failure.code : response.status === 413 ? "payload_too_large" : "unknown";
  finished({ ok: false, fail_code: code });
  const reason = typeof failure.error === "string" ? failure.error : `${APP_NAME} couldn't read it. Try again.`;
  return { ok: false, problem: unreadable(name, item.id, reason) };
}
