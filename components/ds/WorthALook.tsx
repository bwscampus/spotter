import { TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

/** What an upload left for the person to check, a line each. */
export function WorthALook({ notes, className }: { notes: readonly string[]; className?: string }) {
  if (notes.length === 0) return null;
  return (
    <ul className={cn("flex flex-col gap-2", className)} aria-label="Worth a look">
      {notes.map((note) => (
        <li key={note} className="flex items-start gap-2 text-slate">
          <TriangleAlert aria-hidden="true" className="mt-1 size-5 shrink-0 text-warning" />
          <span className="min-w-0 break-words">{note}</span>
        </li>
      ))}
    </ul>
  );
}
