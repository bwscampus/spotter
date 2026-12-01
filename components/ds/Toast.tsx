"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { TOAST_MS, type ToastKind } from "@/lib/ui/toast";

// =============================================================================
// Toasts: one short message after an action, bottom right of the page
// (docs/DESIGN_HANDOFF.md, X-System).
//
//   - One at a time. A new toast replaces the one showing.
//   - Success and info leave after 4 seconds, undo after 6. Errors stay.
//   - The clock stops while the mouse or the keyboard focus is on the toast,
//     so nobody loses "Undo" while reaching for it.
//   - It fades in over 200 ms, or just appears with reduced motion.
//
// Wrap the app in <ToastProvider>, then call useToast().show(...) anywhere.
// =============================================================================

export interface ToastAction {
  label: string;
  onAction: () => void;
}

export interface ToastInput {
  kind: ToastKind;
  /** Success says what happened. An error says what to do. */
  message: string;
  action?: ToastAction;
}

interface ShownToast extends ToastInput {
  /** Changes with every show(), so the same message twice still fades in and restarts the clock. */
  id: number;
}

interface ToastApi {
  show: (toast: ToastInput) => void;
  dismiss: () => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error("useToast needs a <ToastProvider> above it.");
  return api;
}

/** The little square at the start of a toast. */
const ICONS: Record<ToastKind, { glyph: string; className: string }> = {
  success: { glyph: "✓", className: "bg-sb-ok text-white" },
  error: { glyph: "!", className: "bg-sb-stamp text-white" },
  info: { glyph: "i", className: "border-[1.5px] border-white" },
  undo: { glyph: "−", className: "border-[1.5px] border-white" },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ShownToast | null>(null);
  const [paused, setPaused] = useState(false);

  const dismiss = useCallback(() => setToast(null), []);
  const show = useCallback((input: ToastInput) => {
    setPaused(false);
    setToast({ ...input, id: Date.now() + Math.random() });
  }, []);

  // The clock. It starts again from the top after a pause.
  useEffect(() => {
    if (!toast || paused) return;
    const ms = TOAST_MS[toast.kind];
    if (ms === null) return;
    const timer = window.setTimeout(() => setToast(null), ms);
    return () => window.clearTimeout(timer);
  }, [toast, paused]);

  const api = useMemo(() => ({ show, dismiss }), [show, dismiss]);
  const isError = toast?.kind === "error";

  return (
    <ToastContext.Provider value={api}>
      {children}
      {/*
        Two regions that are always on the page, one polite and one urgent.
        Screen readers only announce text that appears inside a region they
        already know about, so the regions stay and the toast comes and goes.
      */}
      <div className="sb pointer-events-none fixed right-6 bottom-6 z-50 flex max-w-[calc(100vw-48px)] flex-col items-end">
        <div role="status">{toast && !isError && <ToastCard key={toast.id} toast={toast} onDismiss={dismiss} onPause={setPaused} />}</div>
        <div role="alert">{toast && isError && <ToastCard key={toast.id} toast={toast} onDismiss={dismiss} onPause={setPaused} />}</div>
      </div>
    </ToastContext.Provider>
  );
}

function ToastCard({ toast, onDismiss, onPause }: { toast: ShownToast; onDismiss: () => void; onPause: (paused: boolean) => void }) {
  const isError = toast.kind === "error";
  const icon = ICONS[toast.kind];
  // An error is white with a red border, so it can't be mistaken for good news.
  const skin = isError ? "border-2 border-sb-stamp bg-white text-sb-ink" : "bg-sb-ink text-white";
  const buttonLine = isError ? "border-sb-ink text-sb-ink" : "border-white text-white";

  // The clock stays stopped while EITHER the mouse or the keyboard focus is on
  // the toast, so the two are remembered apart.
  const held = useRef({ hover: false, focus: false });
  const hold = (change: Partial<{ hover: boolean; focus: boolean }>) => {
    held.current = { ...held.current, ...change };
    onPause(held.current.hover || held.current.focus);
  };

  return (
    <div
      className={`pointer-events-auto flex w-[420px] max-w-full animate-sb-fade items-center gap-3 px-3.5 py-3 text-[15px] leading-snug font-medium shadow-sb-toast ${skin}`}
      onMouseEnter={() => hold({ hover: true })}
      onMouseLeave={() => hold({ hover: false })}
      onFocus={() => hold({ focus: true })}
      // Focus moving from one of the toast's buttons to the other is not leaving it.
      onBlur={(event) => hold({ focus: event.currentTarget.contains(event.relatedTarget) })}
    >
      <span aria-hidden="true" className={`grid h-6 w-6 flex-none place-items-center font-sb-mono text-sm font-bold ${icon.className}`}>
        {icon.glyph}
      </span>
      <span className="flex-1">{toast.message}</span>
      {toast.action && (
        <button
          type="button"
          className={`min-h-11 cursor-pointer border bg-transparent px-2.5 text-sm font-semibold ${buttonLine}`}
          onClick={() => {
            // Dismiss first: the action may show a toast of its own ("Restored"), which must not be cleared.
            onDismiss();
            toast.action?.onAction();
          }}
        >
          {toast.action.label}
        </button>
      )}
      <button
        type="button"
        aria-label="Dismiss"
        className={`min-h-11 w-11 cursor-pointer border-0 bg-transparent text-lg ${isError ? "text-sb-ink" : "text-white"}`}
        onClick={onDismiss}
      >
        ×
      </button>
    </div>
  );
}
