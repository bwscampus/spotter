"use client";

import { Plus, TriangleAlert } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useId, useState, type KeyboardEvent } from "react";
import { presets } from "@/lib/motion/presets";
import { noMatch, suggestTeams, teamName, type GameTeam } from "@/lib/createGame";
import { teamDetail } from "@/lib/teams";
import { cn } from "@/lib/utils";

// =============================================================================
// One of Create Game's two team lines (SPEC: "a search bar (bar-not box)").
// Typing shows the account's teams under the line, and "Add a team" is always
// the last suggestion: it opens the drop box under the lines (Jed, Dec 30: on
// this page, not a trip to Teams and back). Once the other line has a team, only teams of
// its sport are offered until something is typed (Jed, Dec 2). An ARIA
// combobox: arrows move, Enter picks, Escape closes.
// =============================================================================

export function TeamLine({
  label,
  teams,
  team,
  other,
  otherLabel,
  warning,
  onAdd,
  onPick,
}: {
  label: string;
  teams: readonly GameTeam[];
  /** The team in this line, or null. */
  team: GameTeam | null;
  /** The team in the other line, which decides the sport offered first. */
  other: GameTeam | null;
  /** What the other line is called: Home, Away, Team 1 or Team 2. */
  otherLabel: string;
  /** A different sport from the other line's, or null. */
  warning: string | null;
  /** "Add a team": the drop box for this line. */
  onAdd: () => void;
  onPick: (team: GameTeam | null) => void;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const shown = suggestTeams(teams, query, other);
  // One more row than teams: Add a team, always last.
  const count = shown.length + 1;
  const optionId = (index: number) => `${id}-option-${index}`;
  const value = team && !open ? teamName(team) : query;

  const pick = (next: GameTeam) => {
    onPick(next);
    setQuery("");
    setOpen(false);
  };

  const add = () => {
    setQuery("");
    setOpen(false);
    onAdd();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      setActive((at) => (at + (event.key === "ArrowDown" ? 1 : count - 1)) % count);
    } else if (event.key === "Enter" && open) {
      event.preventDefault();
      if (active < shown.length) pick(shown[active]);
      else add();
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
    }
  };

  return (
    <div className="relative flex flex-col gap-1">
      <label htmlFor={`${id}-input`} className="text-slate">
        {label}
      </label>
      <input
        id={`${id}-input`}
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open ? optionId(active) : undefined}
        aria-describedby={warning ? `${id}-warning` : team ? `${id}-detail` : undefined}
        autoComplete="off"
        placeholder="Search your teams"
        className="w-full border-0 border-b border-edge bg-transparent py-3 text-title font-light text-ink placeholder:text-body placeholder:text-slate focus:border-azure focus:shadow-[0_1px_0_0_var(--sc-azure)] focus-visible:outline-none"
        value={value}
        onFocus={() => {
          setQuery("");
          setActive(0);
          setOpen(true);
        }}
        onBlur={() => setOpen(false)}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
          setOpen(true);
          if (team) onPick(null);
        }}
        onKeyDown={onKeyDown}
      />
      {warning ? (
        <p id={`${id}-warning`} className="flex items-start gap-2 text-warning">
          <TriangleAlert aria-hidden="true" className="mt-1 size-5 shrink-0" />
          {warning}
        </p>
      ) : team ? (
        <p id={`${id}-detail`} className="text-slate">
          {teamDetail(team)}
        </p>
      ) : null}

      <AnimatePresence>
        {open ? (
          <motion.ul
            key="list"
            id={`${id}-list`}
            role="listbox"
            aria-label={`${label} suggestions`}
            variants={presets.rise}
            initial="hidden"
            animate="shown"
            exit="exit"
            // Keeps the input focused, so a click picks instead of closing the list first.
            onMouseDown={(event) => event.preventDefault()}
            className="frosted-strong absolute top-full right-0 left-0 z-20 mt-2 max-h-[22rem] overflow-y-auto rounded-glass pt-2"
          >
            {shown.map((choice, index) => (
              <li
                key={choice.id}
                id={optionId(index)}
                role="option"
                aria-selected={index === active}
                onMouseEnter={() => setActive(index)}
                onClick={() => pick(choice)}
                className={cn("cursor-pointer px-5 py-3", index === active && "bg-ink/[0.06]")}
              >
                <span className="block text-ink">{teamName(choice)}</span>
                <span className="block text-slate">{teamDetail(choice)}</span>
              </li>
            ))}
            {shown.length === 0 && query.trim() ? <li className="px-5 py-3 text-slate">{noMatch(query, other, otherLabel)}</li> : null}
            {/* Pinned to the bottom, so it shows however many teams there are. */}
            <li
              id={optionId(shown.length)}
              role="option"
              aria-selected={active === shown.length}
              onMouseEnter={() => setActive(shown.length)}
              onClick={add}
              className={cn("sticky bottom-0 cursor-pointer bg-surface pb-2", shown.length > 0 && "mt-1 border-t border-rule pt-1")}
            >
              <span className={cn("flex items-center gap-3 px-5 py-3 text-azure", active === shown.length && "bg-ink/[0.06]")}>
                <Plus aria-hidden="true" className="size-5" />
                Add a team
              </span>
            </li>
          </motion.ul>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
