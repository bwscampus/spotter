"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { Button } from "./Button";
import { Band } from "./Surface";

// =============================================================================
// The confirm modal (docs/DESIGN_HANDOFF.md, X-System): for actions you can't
// take back, and for "leave without saving?".
//
// It is the browser's own <dialog>, opened with showModal(). That gives us,
// with no code of our own: the rest of the page can't be reached while it is
// open, Esc closes it, focus goes back to the button that opened it, and a
// click on the dark backdrop does nothing (so a stray click can't confirm or
// cancel). We add one thing: focus starts on Cancel, the safe choice.
// =============================================================================

export type ModalTone = "danger" | "neutral";

export function ConfirmModal({
  open,
  tone = "neutral",
  band,
  title,
  children,
  confirmLabel,
  cancelLabel = "Cancel",
  confirmDisabled = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  /** "danger" is the red band and red button, for deleting. */
  tone?: ModalTone;
  /** The band's label, in capitals: "DELETE TEAM". */
  band: string;
  /** The question: "Delete Harbor Prep football?" */
  title: string;
  /** What will happen, and anything extra such as a field to type DELETE in. */
  children: ReactNode;
  /** Names the action, never just "OK": "Delete team". */
  confirmLabel: string;
  cancelLabel?: string;
  confirmDisabled?: boolean;
  /** Called when the action button is pressed. The modal then closes by itself. */
  onConfirm: () => void;
  /** Called once each time the modal closes: Cancel, Esc, or after confirming. Set `open` to false here. */
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  // Keep the real dialog in step with `open`.
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) {
      element.showModal();
      cancel.current?.focus();
    } else if (!open && element.open) {
      element.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      // Every way of closing ends up here, and only here: Esc, Cancel and the action
      // button all close the dialog, and the dialog then tells us once.
      onClose={onClose}
      className="sb m-auto w-[520px] max-w-[calc(100%-32px)] border-2 border-sb-ink bg-white p-0 text-sb-ink shadow-sb-modal backdrop:bg-sb-ink/45"
    >
      <Band tone={tone === "danger" ? "stamp" : "ink"}>
        <span>{band}</span>
      </Band>
      <div className="px-[22px] py-5">
        <h2 id={titleId} className="m-0 font-sb-cond text-[26px] font-bold leading-[1.1]">
          {title}
        </h2>
        <div className="mt-2.5 text-base text-sb-ink-2">{children}</div>
        <div className="mt-5 flex justify-end gap-3">
          <Button ref={cancel} variant="outline" onClick={() => dialog.current?.close()}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === "danger" ? "primary" : "ink"}
            disabled={confirmDisabled}
            onClick={() => {
              onConfirm();
              dialog.current?.close();
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
