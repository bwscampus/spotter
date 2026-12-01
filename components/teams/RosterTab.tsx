"use client";

import { useEffect, useRef, useState } from "react";
import { Segmented } from "@/components/ds/Segmented";
import { api } from "@/lib/apiClient";
import { writePronunciations } from "@/lib/rosters/pronunciations";
import { filterPlayers, MAX_PRONUNCIATION, readPronunciations, type RosterFilter, type TeamPlayer } from "@/lib/teams/detail";

const TH = "sticky top-0 border-b-2 border-sb-ink bg-white px-3 py-2 text-left font-sb-mono text-xs font-semibold whitespace-nowrap";
const TD = "h-12 border-b border-sb-rule px-3 align-middle";

/** How long after the last key a pronunciation is saved. */
const SAVE_AFTER_MS = 700;

type Saving = "idle" | "saving" | "saved" | "failed";

/**
 * One player's pronunciation box: every way to say his name, comma separated,
 * as the old editor's "Also said as" box. It saves itself a moment after
 * typing stops, when it is left, and when the page is left with a save still
 * waiting. Saves go one after another, so the last one typed is the one kept.
 */
function PronunciationCell({ teamId, player, onSaved }: { teamId: string; player: TeamPlayer; onSaved: (id: string, value: string[]) => void }) {
  const [value, setValue] = useState(writePronunciations(player.pronunciations));
  const [state, setState] = useState<Saving>("idle");
  const saved = useRef(writePronunciations(player.pronunciations));
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const waiting = useRef<string | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const url = `/api/rosters/${encodeURIComponent(teamId)}/players/${encodeURIComponent(player.id)}`;

  function save(text: string) {
    clearTimeout(timer.current);
    waiting.current = null;
    queue.current = queue.current.then(async () => {
      const list = readPronunciations(text);
      if (list === null || writePronunciations(list) === saved.current) return;
      setState("saving");
      const done = await api<{ pronunciations: string[] }>("PATCH", url, { pronunciation: text });
      if (!done.ok) {
        setState("failed");
        return;
      }
      saved.current = writePronunciations(done.data.pronunciations);
      onSaved(player.id, done.data.pronunciations);
      setState("saved");
    });
  }

  // Leaving the page (another tab, Back) with a save still waiting sends it now.
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  useEffect(
    () => () => {
      if (waiting.current !== null) saveRef.current(waiting.current);
      clearTimeout(timer.current);
    },
    [],
  );

  const label = `Pronunciation for #${player.jersey ?? "?"} ${[player.first, player.last].filter(Boolean).join(" ")}`;
  return (
    <span className="flex items-center gap-2">
      <input
        type="text"
        value={value}
        maxLength={MAX_PRONUNCIATION}
        aria-label={label}
        placeholder="Add pronunciation"
        onChange={(event) => {
          setValue(event.target.value);
          setState("idle");
          clearTimeout(timer.current);
          const next = event.target.value;
          waiting.current = next;
          timer.current = setTimeout(() => save(next), SAVE_AFTER_MS);
        }}
        onBlur={() => save(value)}
        className={`box-border h-11 w-[220px] border-2 bg-white px-2 font-sb-board text-[15px] text-sb-stamp placeholder:text-sb-ink-3 ${value.trim() ? "border-sb-rule-3" : "border-sb-warn"}`}
      />
      {/* Said, not only shown: a screen reader hears that it saved, or didn't. */}
      <span role="status" className="w-[86px] font-sb-mono text-xs font-semibold">
        {state === "saving" ? <span className="text-sb-ink-3">Saving…</span> : state === "saved" ? <span className="text-sb-ok">Saved</span> : state === "failed" ? <span className="text-sb-stamp">Not saved</span> : null}
      </span>
    </span>
  );
}

/** The Roster tab (design: T-Detail): every player, with the pronunciation typed in place. Changes save as you type. */
export function RosterTab({ teamId, players: initial }: { teamId: string; players: TeamPlayer[] }) {
  const [players, setPlayers] = useState(initial);
  const [filter, setFilter] = useState<RosterFilter>("all");
  const missing = players.filter((player) => !player.pronunciations[0]).length;
  // Who is shown is settled when the filter is picked, so a row doesn't vanish while its box is being typed in.
  const [shownIds, setShownIds] = useState(() => filterPlayers(initial, "all").map((player) => player.id));
  const shown = shownIds.map((id) => players.find((player) => player.id === id)).filter((player): player is TeamPlayer => Boolean(player));

  const onSaved = (id: string, value: string[]) => setPlayers((all) => all.map((player) => (player.id === id ? { ...player, pronunciations: value } : player)));

  if (players.length === 0) {
    return <p className="m-0 border-2 border-sb-ink bg-white px-4 py-6 text-[15px]">No players on this team yet. Upload a roster to add them.</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <Segmented
          label="Show"
          name="roster-filter"
          value={filter}
          onChange={(next) => {
            setFilter(next);
            setShownIds(filterPlayers(players, next).map((player) => player.id));
          }}
          options={[
            { value: "all", label: `All (${players.length})` },
            { value: "missing", label: `Missing pronunciation (${missing})` },
          ]}
        />
        <p className="m-0 text-sm text-sb-ink-2">
          Write it how it sounds: <span className="font-sb-board text-sb-stamp">kass-teh-YAH-no</span> (stressed syllable in caps). Two ways to say it? Put a comma between them. Changes save as you type.
        </p>
      </div>
      {shown.length === 0 ? (
        <p role="status" className="m-0 border-2 border-sb-ink bg-white px-4 py-6 text-[15px]">
          Every player has a pronunciation.
        </p>
      ) : (
        <div className="relative overflow-x-auto border-2 border-sb-ink bg-white">
          <table className="w-full min-w-[900px] border-collapse text-[15px]">
            <caption className="sr-only">Roster</caption>
            <thead>
              <tr>
                {["#", "FIRST", "LAST", "PRONUNCIATION", "POS", "GRADE", "HT", "WT"].map((head) => (
                  <th key={head} scope="col" className={TH}>
                    {head}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((player) => (
                <tr key={player.id} className={player.pronunciations[0] ? "" : "bg-sb-warn-fill"}>
                  {/* "0" and "00" are kept as they were written. */}
                  <td className={`${TD} font-sb-mono font-semibold`}>{player.jersey ?? ""}</td>
                  <td className={TD}>{player.first ?? ""}</td>
                  <td className={`${TD} font-semibold`}>{player.last}</td>
                  <td className={`${TD} py-1`}>
                    <PronunciationCell teamId={teamId} player={player} onSaved={onSaved} />
                  </td>
                  <td className={TD}>{player.position ?? ""}</td>
                  <td className={TD}>{player.grade ?? ""}</td>
                  <td className={`${TD} font-sb-mono`}>{player.height ?? ""}</td>
                  <td className={`${TD} font-sb-mono`}>{player.weight ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
