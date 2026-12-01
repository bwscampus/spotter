import { Upload } from "lucide-react";
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button } from "./Button";

// The only two boxes in the app (SPEC: "I am on a mission to avoid boxes").

/** A tile: a player on the board, or any piece of content that is one thing. */
export function Tile({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-tile border border-rule bg-surface p-6", className)} {...props} />;
}

/** The one upload box on a team's page: a row, not a panel. */
export function UploadRow({
  title,
  hint,
  action = "Choose files",
  dragging = false,
}: {
  title: ReactNode;
  hint: ReactNode;
  action?: string;
  dragging?: boolean;
}) {
  return (
    <div
      data-dragging={dragging || undefined}
      className="flex items-center gap-5 rounded-tile border border-dashed border-rule bg-surface/70 px-6 py-5 transition-[border-color,background-color] duration-200 data-dragging:border-azure data-dragging:bg-azure-50"
    >
      <Upload aria-hidden="true" className="size-6 shrink-0 text-azure" />
      <div className="min-w-0 flex-1">
        <p className="text-ink">{title}</p>
        <p className="text-slate">{hint}</p>
      </div>
      <Button variant="glass">{action}</Button>
    </div>
  );
}
