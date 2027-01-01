"use client";

import { Redo2, Undo2 } from "lucide-react";
import { useEffect, useId, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { IconButton } from "./Rows";

// Editing in place (SPEC, team page: "editable with just a click, undo redo
// arrows above it"). A cell shows its value; a click turns it into lines to
// type on (never boxes), Enter or clicking away saves, Escape puts it back. One
// that can't be saved stays open, with what was typed and why.

export type CellField = {
  key: string;
  label: string;
  value: string;
  placeholder?: string;
  /** One entry per line, for lists like stats; Cmd/Ctrl+Enter saves. */
  multiline?: boolean;
  hint?: string;
};

const line =
  "w-full border-0 border-b border-edge bg-transparent py-1 text-body text-ink placeholder:text-slate focus:border-azure focus:shadow-[0_1px_0_0_var(--sc-azure)] focus-visible:outline-none";

/**
 * A cell you click to edit. `children` is how it reads; `fields` are what it
 * edits (a name cell edits first, last and position at once). `onSave` gets
 * every field's text, only when something changed, and answers why it didn't
 * save: at once when the text itself is the trouble, or once the save fails.
 */
export function EditableCell({
  label,
  fields,
  onSave,
  children,
  startEditing = false,
  onClose,
  className,
}: {
  label: string;
  fields: CellField[];
  onSave: (values: Record<string, string>) => string | null | Promise<string | null>;
  children: ReactNode;
  startEditing?: boolean;
  /** Editing ended, saved or not. */
  onClose?: () => void;
  className?: string;
}) {
  const [editing, setEditing] = useState(startEditing);
  const [values, setValues] = useState<Record<string, string>>(() => (startEditing ? Object.fromEntries(fields.map((field) => [field.key, field.value])) : {}));
  const [problem, setProblem] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const shown = useRef<HTMLButtonElement>(null);
  // Enter and Escape leave the keyboard where it was; a click elsewhere takes it there.
  const comeBack = useRef(false);
  const id = useId();

  const open = () => {
    setValues(Object.fromEntries(fields.map((field) => [field.key, field.value])));
    setProblem(null);
    setEditing(true);
  };
  useEffect(() => {
    // A cell that reopens because its save failed doesn't take the keyboard from what's being typed now.
    const busy = document.activeElement?.closest("input, textarea");
    if (editing && !busy) box.current?.querySelector<HTMLElement>("input, textarea")?.focus();
    if (!editing && comeBack.current) shown.current?.focus();
    comeBack.current = false;
  }, [editing]);

  const close = () => {
    setProblem(null);
    setEditing(false);
    onClose?.();
  };
  const save = () => {
    if (!fields.some((field) => (values[field.key] ?? "") !== field.value)) return close();
    const saved = onSave(values);
    if (typeof saved === "string") return setProblem(saved);
    setProblem(null);
    setEditing(false);
    void Promise.resolve(saved).then((why) => {
      if (why === null) return onClose?.();
      setProblem(why);
      setEditing(true);
    });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>, multiline?: boolean) => {
    if (event.key === "Escape") {
      event.preventDefault();
      comeBack.current = true;
      close();
    } else if (event.key === "Enter" && (!multiline || event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      comeBack.current = true;
      save();
    }
  };
  // Clicking away saves: focus left the cell's own fields.
  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (!box.current?.contains(event.relatedTarget as Node | null)) save();
  };

  if (!editing) {
    return (
      <button
        ref={shown}
        type="button"
        onClick={open}
        aria-label={`Edit ${label}`}
        className={cn(
          "-mx-2 block min-h-12 w-[calc(100%+1rem)] rounded-md px-2 py-2 text-left wrap-break-word transition-colors hover:bg-ink/[0.04] focus-visible:bg-ink/[0.04]",
          className,
        )}
      >
        {children}
      </button>
    );
  }

  return (
    <div ref={box} onBlur={onBlur} className={cn("flex flex-col gap-2 py-1", className)}>
      {fields.map((field) => {
        const fieldId = `${id}-${field.key}`;
        const props = {
          id: fieldId,
          "aria-label": field.label,
          placeholder: field.placeholder ?? field.label,
          value: values[field.key] ?? "",
          "aria-describedby": [field.hint && `${fieldId}-hint`, problem && `${id}-problem`].filter(Boolean).join(" ") || undefined,
        };
        return (
          <div key={field.key}>
            {field.multiline ? (
              <textarea
                {...props}
                rows={Math.max(2, (values[field.key] ?? "").split("\n").length)}
                onChange={(e) => setValues((v) => ({ ...v, [field.key]: e.target.value }))}
                onKeyDown={(e) => onKeyDown(e, true)}
                className={cn(line, "resize-none [field-sizing:content]")}
              />
            ) : (
              <input {...props} onChange={(e) => setValues((v) => ({ ...v, [field.key]: e.target.value }))} onKeyDown={(e) => onKeyDown(e)} className={line} />
            )}
            {field.hint ? (
              <p id={`${fieldId}-hint`} className="mt-1 text-slate">
                {field.hint}
              </p>
            ) : null}
          </div>
        );
      })}
      {problem ? (
        <p role="alert" id={`${id}-problem`} className="text-danger">
          {problem}
        </p>
      ) : null}
    </div>
  );
}

/** The undo and redo arrows above an editable list. */
export function UndoRedo({ onUndo, onRedo, canUndo, canRedo }: { onUndo: () => void; onRedo: () => void; canUndo: boolean; canRedo: boolean }) {
  return (
    <div className="flex items-center gap-1">
      <IconButton icon={Undo2} label="Undo" onClick={onUndo} disabled={!canUndo} className="disabled:opacity-40" />
      <IconButton icon={Redo2} label="Redo" onClick={onRedo} disabled={!canRedo} className="disabled:opacity-40" />
    </div>
  );
}
