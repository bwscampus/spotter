import Busboy from "busboy";
import { Readable } from "node:stream";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import type { UploadItem } from "./read";
import { MAX_BODY_BYTES, MAX_FILE_BYTES, MAX_FILES, MAX_TEXT_CHARS, MAX_TOTAL_BYTES } from "@/lib/uploadLimits";

// =============================================================================
// Reads an upload's form as it arrives (busboy, the standard streaming
// multipart parser): each `file` field into one buffer, and the pasted `text`
// field. The whole request is never held twice, which `request.formData()`
// does several times over (a 90 MB upload took ~900 MB). It stops the moment
// the files pass 90 MB together or there are more than 10; a file over 20 MB
// is let go and marked, so the others still read. Nothing touches the disk,
// and a file's name and type are never read (TECH_RULES 3).
// =============================================================================

export type UploadForm =
  | { kind: "ok"; files: UploadItem[]; text: string | null }
  | { kind: "too_large" }
  | { kind: "too_many_files" }
  | { kind: "text_too_long" }
  | { kind: "unreadable" };

export function readUploadForm(request: Request): Promise<UploadForm> {
  const declared = Number(request.headers.get("content-length") ?? Number.NaN);
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return Promise.resolve({ kind: "too_large" });
  const contentType = request.headers.get("content-type");
  if (!request.body || !contentType?.toLowerCase().startsWith("multipart/form-data")) return Promise.resolve({ kind: "unreadable" });

  let parser: Busboy.Busboy;
  try {
    parser = Busboy({
      headers: { "content-type": contentType },
      // One byte past the limit: busboy marks a file that reaches it, and exactly 20 MB is allowed.
      limits: { files: MAX_FILES, fileSize: MAX_FILE_BYTES + 1, fields: 5, fieldSize: 4 * MAX_TEXT_CHARS, parts: MAX_FILES + 5 },
    });
  } catch {
    return Promise.resolve({ kind: "unreadable" });
  }

  return new Promise((resolve) => {
    const source = Readable.fromWeb(request.body as unknown as NodeReadableStream);
    const files: UploadItem[] = [];
    let text: string | null = null;
    let total = 0;
    let settled = false;
    const finish = (result: UploadForm) => {
      if (settled) return;
      settled = true;
      if (result.kind !== "ok") {
        // Stop reading: whatever else the client sends is dropped.
        source.unpipe(parser);
        source.destroy();
      }
      resolve(result);
    };

    parser.on("file", (name, stream) => {
      if (name !== "file") {
        stream.resume();
        return;
      }
      const item: UploadItem = { bytes: new Uint8Array(0) };
      files.push(item);
      let chunks: Buffer[] = [];
      let size = 0;
      stream.on("data", (chunk: Buffer) => {
        total += chunk.length;
        if (total > MAX_TOTAL_BYTES) return finish({ kind: "too_large" });
        if (item.tooLarge) return;
        chunks.push(chunk);
        size += chunk.length;
      });
      // Past 20 MB: this file is dropped and marked, and the rest still read.
      stream.on("limit", () => {
        item.tooLarge = true;
        chunks = [];
      });
      stream.on("end", () => {
        if (!item.tooLarge) item.bytes = new Uint8Array(Buffer.concat(chunks, size));
        chunks = [];
      });
    });

    parser.on("field", (name, value, info) => {
      if (name !== "text") return;
      if (info.valueTruncated) return finish({ kind: "text_too_long" });
      text = value;
    });
    parser.on("filesLimit", () => finish({ kind: "too_many_files" }));
    parser.on("fieldsLimit", () => finish({ kind: "unreadable" }));
    parser.on("partsLimit", () => finish({ kind: "unreadable" }));
    parser.on("error", () => finish({ kind: "unreadable" }));
    parser.on("close", () => finish({ kind: "ok", files, text }));
    source.on("error", () => finish({ kind: "unreadable" }));
    source.pipe(parser);
  });
}
