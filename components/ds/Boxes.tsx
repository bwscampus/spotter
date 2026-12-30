"use client";

import { Upload } from "lucide-react";
import { useRef, useState, type DragEvent, type HTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button } from "./Button";

// The only two boxes in the app (SPEC: "I am on a mission to avoid boxes").

/** A tile: a player on the board, or any piece of content that is one thing. */
export function Tile({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-tile border border-rule bg-surface p-6", className)} {...props} />;
}

/** What the upload engine takes (lib/upload/detect.ts): the file picker shows these. */
export const UPLOAD_ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,.xlsx,.docx,.csv,.txt,application/pdf,image/*,text/plain,text/csv";

/**
 * The one upload box: a row, not a panel. With `onFiles` it's a real drop
 * target: dragging files over it lights it, dropping or choosing them hands
 * them over. Without it, it only shows the look (the styleguide).
 */
export function UploadRow({
  title,
  hint,
  action = "Choose files",
  dragging = false,
  onFiles,
  disabled = false,
}: {
  title: ReactNode;
  hint: ReactNode;
  action?: string;
  dragging?: boolean;
  onFiles?: (files: File[]) => void;
  disabled?: boolean;
}) {
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const take = (list: FileList | null) => {
    const files = list ? [...list] : [];
    if (files.length > 0 && !disabled) onFiles?.(files);
  };
  const drop = onFiles
    ? {
        onDragOver: (event: DragEvent) => {
          event.preventDefault();
          if (!disabled) setOver(true);
        },
        onDragLeave: () => setOver(false),
        onDrop: (event: DragEvent) => {
          event.preventDefault();
          setOver(false);
          take(event.dataTransfer.files);
        },
      }
    : {};
  return (
    <div
      data-dragging={dragging || over || undefined}
      // Anywhere in the box opens the file picker (Jed, Dec 7). Its button is the keyboard's way in.
      onClick={onFiles && !disabled ? (event) => event.target !== input.current && input.current?.click() : undefined}
      className={cn(
        "flex items-center gap-5 max-md:flex-wrap max-md:gap-4 max-md:px-5 rounded-tile border border-dashed border-edge bg-surface/70 px-6 py-5 transition-[border-color,background-color] duration-200 data-dragging:border-azure data-dragging:bg-azure-50",
        onFiles && !disabled && "cursor-pointer hover:border-azure",
      )}
      {...drop}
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
          multiple
          accept={UPLOAD_ACCEPT}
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
