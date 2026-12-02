"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Button } from "./Button";
import { ProfileButton } from "./ProfileButton";

/**
 * The profile button and the small centred window it opens: the signed-in
 * email and Sign out (Jed, Dec 1). The full profile window (SPEC, Top-Right
 * Corner Profile) replaces it later.
 */
export function AccountWindow({
  initials,
  email,
  onSignOut,
  signingOut = false,
  problem,
}: {
  initials: string;
  email: string;
  onSignOut: () => void;
  signingOut?: boolean;
  /** Shown when Sign out didn't go through. */
  problem?: string;
}) {
  return (
    <Dialog.Root>
      <Dialog.Trigger render={<ProfileButton initials={initials} />} />
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-ink/20 transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Dialog.Popup className="frosted-strong fixed top-1/2 left-1/2 z-50 w-[min(420px,calc(100vw-4rem))] -translate-x-1/2 -translate-y-1/2 rounded-glass bg-surface/90 p-8 text-ink transition-[opacity,scale] duration-200 data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0">
          <Dialog.Title className="text-title">Your account</Dialog.Title>
          <Dialog.Description className="mt-2 text-slate">
            Signed in as
            <span className="block font-medium [overflow-wrap:anywhere] text-ink">{email}</span>
          </Dialog.Description>
          {problem ? (
            <p role="alert" className="mt-4 text-danger">
              {problem}
            </p>
          ) : null}
          <div className="mt-8 flex flex-wrap items-center justify-end gap-3">
            <Dialog.Close render={<Button variant="quiet" />}>Close</Dialog.Close>
            <Button variant="glass" onClick={onSignOut} disabled={signingOut} className="hover:border-danger hover:bg-danger/[0.06] hover:text-danger">
              {signingOut ? "Signing out…" : "Sign out"}
            </Button>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
