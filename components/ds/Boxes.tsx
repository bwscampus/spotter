"use client";

import { Upload } from "lucide-react";
import { useEffect, useRef, useState, type HTMLAttributes, type ReactNode } from "react";
import { UPLOAD_ACCEPT } from "@/lib/uploadAccept";
import { cn } from "@/lib/utils";
import { Button } from "./Button";

// The only two boxes in the app (SPEC: "I am on a mission to avoid boxes").

/** A tile: a player on the board, or any piece of content that is one thing. */
export function Tile({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-tile border border-rule bg-surface p-6", className)} {...props} />;
}

const holdsFiles = (event: DragEvent) => event.dataTransfer?.types.includes("Files") ?? false;

/**
 * The one upload box: a row, not a panel. With `onFiles` it's a real drop
 * target, and so is the whole page around it (Dec 30: a file let go just
 * outside the box made the browser open it and lose the page): dragging files
 * in lights it, dropping or choosing them hands them over. `onText` takes
 * words dragged onto the box, like a roster out of an email. Without them, it
 * only shows the look (the styleguide).
 */
export function UploadRow({
  title,
  hint,
  action = "Choose files",
  dragging = false,
  onFiles,
  onText,
  accept = UPLOAD_ACCEPT,
  multiple = true,
  disabled = false,
}: {
  title: ReactNode;
  hint: ReactNode;
  action?: string;
  dragging?: boolean;
  onFiles?: (files: File[]) => void;
  onText?: (text: string) => void;
  /** What the file picker shows (lib/uploadAccept.ts). */
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
}) {
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const take = (list: FileList | null) => {
    const files = list ? [...list] : [];
    if (files.length > 0 && !disabled) onFiles?.(files);
  };

  useEffect(() => {
    if (!onFiles) return;
    const onBox = (event: DragEvent) => event.target instanceof Node && (box.current?.contains(event.target) ?? false);
    const takes = (event: DragEvent) => holdsFiles(event) || (onText !== undefined && onBox(event));
    const onDragOver = (event: DragEvent) => {
      if (!takes(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = disabled ? "none" : "copy";
      setOver(!disabled);
    };
    const onDragLeave = (event: DragEvent) => {
      // Out of the window, not onto something else in it.
      if (event.relatedTarget === null) setOver(false);
    };
    const onDrop = (event: DragEvent) => {
      setOver(false);
      if (!takes(event)) return;
      event.preventDefault();
      if (disabled) return;
      const files = [...(event.dataTransfer?.files ?? [])];
      const text = event.dataTransfer?.getData("text/plain").trim() ?? "";
      if (files.length > 0) onFiles(files);
      else if (text) onText?.(text);
    };
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [onFiles, onText, disabled]);

  return (
    <div
      ref={box}
      data-dragging={dragging || over || undefined}
      // Anywhere in the box opens the file picker (Jed, Dec 7). Its button is the keyboard's way in.
      onClick={onFiles && !disabled ? (event) => event.target !== input.current && input.current?.click() : undefined}
      className={cn(
        "flex items-center gap-5 max-md:flex-wrap max-md:gap-4 max-md:px-5 rounded-tile border border-dashed border-edge bg-surface/70 px-6 py-5 transition-[border-color,background-color] duration-200 data-dragging:border-azure data-dragging:bg-azure-50",
        onFiles && !disabled && "cursor-pointer hover:border-azure",
      )}
    >
      <Upload aria-hidden="true" className="size-6 shrink-0 text-azure" />
      <div className="min-w-0 flex-1">
        <p className="text-ink">{title}</p>
        <p className="text-slate">{hint}</p>
      </div>
      <Button variant="glass" disabled={disabled} className="max-md:w-full">
        {action}
      </Button>
      {onFiles ? (
        <input
          ref={input}
          type="file"
          multiple={multiple}
          accept={accept}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            take(event.target.files);
            event.target.value = "";
          }}
        />
      ) : null}
    </div>
  );
}
