"use client";

import { Check } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ds/Button";
import { LineInput } from "@/components/ds/LineInput";
import { presets } from "@/lib/motion/presets";
import { PRONUNCIATION_EXAMPLE, PRONUNCIATION_HINT } from "@/lib/players";
import { MISSED_SHOWN, playerName, reasonLine, type MissedRow, type RecapPlayer } from "@/lib/recap/view";
import { whyNotSaved } from "@/lib/whyNotSaved";

// "Missed or unsure" (SPEC, Post-Game Screen; Jed, Dec 5): the players the
// board missed, most missed first, five at a time. Fix pronunciation opens in
// place, two ways: one tap teaches StatCast the spelling the mic wrote, when
// this laptop knows it, and a line takes how the announcer says the name. Both
// are saved on the player for every later game.

const NOT_SAVED = "That didn't save. Try again.";

export function MissedList({
  rows,
  heard,
  onTeach,
  onPronounce,
  openAtStart,
}: {
  rows: MissedRow[];
  /** What the mic wrote for a player, by player id: only spellings that are safe to teach, and only on the laptop that called the game. */
  heard: Readonly<Record<string, string>>;
  onTeach: (player: RecapPlayer, heard: string) => Promise<boolean>;
  onPronounce: (player: RecapPlayer, pronunciation: string) => Promise<boolean>;
  /** A player whose Fix opens with the page (the styleguide's picture of it). */
  openAtStart?: string;
}) {
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<string | null>(openAtStart ?? null);
  const [fixed, setFixed] = useState<readonly string[]>([]);

  if (rows.length === 0) return <p className="mt-3 text-slate">No missed names.</p>;
  const shown = all ? rows : rows.slice(0, MISSED_SHOWN);

  return (
    <>
      <ul className="mt-2">
        {shown.map((row) => {
          const { player } = row;
          const isOpen = open === player.id;
          return (
            <li key={player.id} className="border-b border-rule">
              <div className="flex min-h-12 flex-wrap items-center gap-x-5">
                {/* No min-w-0: in a narrow window the reason and the button wrap under the name instead of running over it. */}
                <p className="flex-1 whitespace-nowrap">
                  {playerName(player)} <span className="text-slate">{player.team}</span>
                </p>
                {fixed.includes(player.id) ? (
                  <p role="status" className="flex shrink-0 items-center gap-2 text-slate">
                    <Check aria-hidden="true" className="size-5" />
                    Saved for future games
                  </p>
                ) : (
                  <>
                    <p className="shrink-0 text-slate">{reasonLine(row)}</p>
                    <Button variant="quiet" aria-expanded={isOpen} className="-mr-3 shrink-0" onClick={() => setOpen(isOpen ? null : player.id)}>
                      Fix pronunciation
                    </Button>
                  </>
                )}
              </div>
              <AnimatePresence initial={false}>
                {isOpen ? (
                  <motion.div key="fix" variants={presets.rise} initial="hidden" animate="shown" exit="exit">
                    <Fix
                      player={player}
                      heard={heard[player.id] ?? null}
                      onTeach={onTeach}
                      onPronounce={onPronounce}
                      onDone={() => {
                        setFixed((ids) => [...ids, player.id]);
                        setOpen(null);
                      }}
                      onCancel={() => setOpen(null)}
                    />
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </li>
          );
        })}
      </ul>
      {!all && rows.length > MISSED_SHOWN ? (
        <Button variant="quiet" className="mt-1 -ml-3" onClick={() => setAll(true)}>
          Show all {rows.length}
        </Button>
      ) : null}
    </>
  );
}

function Fix({
  player,
  heard,
  onTeach,
  onPronounce,
  onDone,
  onCancel,
}: {
  player: RecapPlayer;
  heard: string | null;
  onTeach: (player: RecapPlayer, heard: string) => Promise<boolean>;
  onPronounce: (player: RecapPlayer, pronunciation: string) => Promise<boolean>;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [typed, setTyped] = useState(player.pronunciation ?? "");
  const [busy, setBusy] = useState<"teach" | "type" | null>(null);
  const [failed, setFailed] = useState<string>();

  async function run(kind: "teach" | "type", save: () => Promise<boolean>) {
    setBusy(kind);
    setFailed(undefined);
    const ok = await save();
    const why = ok ? undefined : await whyNotSaved(NOT_SAVED);
    setBusy(null);
    if (ok) onDone();
    else setFailed(why);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (typed.trim()) void run("type", () => onPronounce(player, typed.trim()));
  }

  return (
    <div className="pt-2 pb-3">
      {heard ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p>StatCast heard “{heard}”.</p>
          <Button variant="glass" working={busy === "teach"} disabled={busy !== null} onClick={() => void run("teach", () => onTeach(player, heard))}>
            Teach it as {player.last}
          </Button>
        </div>
      ) : null}
      <form onSubmit={submit} className={heard ? "mt-3 flex flex-wrap items-start gap-4" : "flex flex-wrap items-start gap-4"}>
        <LineInput
          label={heard ? "Or type how you say it" : `How you say ${player.last}`}
          placeholder={PRONUNCIATION_EXAMPLE}
          hint={PRONUNCIATION_HINT}
          error={failed}
          value={typed}
          maxLength={60}
          onChange={(event) => setTyped(event.target.value)}
          className="min-w-64 flex-1"
          autoFocus={!heard}
        />
        <div className="flex gap-2 pt-8">
          <Button type="submit" variant="glass" working={busy === "type"} disabled={busy !== null || !typed.trim()}>
            Save
          </Button>
          <Button variant="quiet" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}
