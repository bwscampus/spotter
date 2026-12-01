"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ds/Button";
import { ConfirmModal } from "@/components/ds/Modal";
import { api } from "@/lib/apiClient";

/**
 * The team page's two actions (design: T-Detail): "Upload new files", and
 * "Delete team", which asks first in a modal and says what goes with it.
 */
export function TeamActions({ id, name, players, games }: { id: string; /** "Harbor Prep football" */ name: string; players: number; games: number }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [trouble, setTrouble] = useState<string | null>(null);

  async function remove() {
    setTrouble(null);
    const done = await api("DELETE", `/api/rosters/${encodeURIComponent(id)}`);
    if (!done.ok) {
      setTrouble(done.status === 0 ? "Couldn't delete. Check your connection and try again." : "Couldn't delete the team. Try again.");
      return;
    }
    router.push("/teams");
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <ButtonLink variant="primary" href={`/teams/${encodeURIComponent(id)}/upload`}>
        Upload new files
      </ButtonLink>
      <Button variant="danger" onClick={() => setAsking(true)}>
        Delete team
      </Button>
      {trouble && (
        <p role="alert" className="m-0 basis-full text-sm font-semibold text-sb-stamp">
          {trouble}
        </p>
      )}
      <ConfirmModal
        open={asking}
        tone="danger"
        band="DELETE TEAM"
        title={`Delete ${name}?`}
        confirmLabel="Delete team"
        onConfirm={() => void remove()}
        onClose={() => setAsking(false)}
      >
        <p className="m-0">
          This removes {players} {players === 1 ? "player" : "players"}, their pronunciations, stats and schedule. You can&apos;t undo it.
        </p>
        {games > 0 && (
          <p className="mt-2.5 mb-0">
            It&apos;s used in {games} {games === 1 ? "game" : "games"}. Past games keep their names. A game still to come will need a new team.
          </p>
        )}
      </ConfirmModal>
    </div>
  );
}
