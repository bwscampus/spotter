"use client";

import { useState, type FormEvent } from "react";
import { Button, ButtonLink } from "@/components/ds/Button";
import { LineInput } from "@/components/ds/LineInput";
import { whyText, type LiveStats, type LiveView } from "@/lib/live/stats/view";

// The Live stats page (Jed, Dec 29): paste the game's SIDEARM address, Check
// shows what it gives for this game, and Save puts it on the live board.

type Answer = { ok: boolean; address?: string; view?: LiveView; error?: string };
const LOST = "That didn't load. Check your connection and try again.";

export function LiveStatsSetup({ gameId, home, away, saved, board }: { gameId: string; home: string; away: string; saved: string; board: string }) {
  const [address, setAddress] = useState(saved);
  const [onGame, setOnGame] = useState(saved);
  const [found, setFound] = useState("");
  const [view, setView] = useState<LiveView | null>(null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState<"check" | "save" | "remove" | null>(null);
  const [said, setSaid] = useState("");

  const send = async (method: "POST" | "PUT", value: string): Promise<Answer> => {
    try {
      const response = await fetch(`/api/games/${encodeURIComponent(gameId)}/live-stats`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: value }),
      });
      return (await response.json()) as Answer;
    } catch {
      return { ok: false, error: LOST };
    }
  };

  const check = async (event: FormEvent) => {
    event.preventDefault();
    setBusy("check");
    setSaid("");
    const answer = await send("POST", address);
    setView(answer.view ?? null);
    // The feed that was found, so Save doesn't look for it again.
    setFound(answer.address ?? "");
    setError(answer.ok ? undefined : (answer.error ?? LOST));
    setBusy(null);
  };
  const save = async (value: string) => {
    setBusy(value ? "save" : "remove");
    const answer = await send("PUT", value);
    setBusy(null);
    if (!answer.ok) return setError(answer.error ?? LOST);
    setOnGame(value);
    setError(undefined);
    if (!value) {
      setAddress("");
      setView(null);
    }
    setSaid(value ? "Saved. The live numbers show on the board." : "Live stats are off for this game.");
  };

  return (
    <>
      <h1 className="text-hero font-light">Live stats</h1>
      <p className="mt-2 text-lead text-slate">
        {away} and {home}
      </p>
      <form onSubmit={(event) => void check(event)} className="mt-block">
        <LineInput
          label="The game's SIDEARM live stats address"
          placeholder="yourschool.com/sidearmstats/mbball/summary"
          value={address}
          error={error}
          onChange={(event) => {
            setAddress(event.target.value);
            setView(null);
            setSaid("");
          }}
          autoComplete="off"
          spellCheck={false}
        />
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button type="submit" variant={view ? "glass" : "primary"} working={busy === "check"} disabled={!address.trim()}>
            Check
          </Button>
          {view ? (
            <Button type="button" working={busy === "save"} onClick={() => void save(found || address)}>
              Save
            </Button>
          ) : null}
          {onGame ? (
            <Button type="button" variant="quiet" working={busy === "remove"} onClick={() => void save("")}>
              Turn off live stats
            </Button>
          ) : null}
        </div>
      </form>
      <p role="status" className="mt-4 text-lead">
        {said}
      </p>
      {said && onGame ? (
        <ButtonLink href={board} variant="glass" className="mt-4">
          Open the board
        </ButtonLink>
      ) : null}
      {view ? <Found view={view} home={home} away={away} /> : null}
    </>
  );
}

const dayText = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

function Found({ view, home, away }: { view: LiveView; home: string; away: string }) {
  if (view.state === "none") {
    const { showing } = view;
    return (
      <div role="alert" className="mt-block text-lead">
        <p>{whyText(view.why)}.</p>
        {view.why === "other_players" ? (
          <p className="mt-2 text-slate">
            Check that the address is for the right team, men&apos;s or women&apos;s, and that both rosters have jersey numbers.
          </p>
        ) : showing ? (
          <p className="mt-2 text-slate">
            It has {showing.away} at {showing.home}
            {showing.date ? `, ${dayText(showing.date)}` : ""}. SIDEARM keeps a school&apos;s last game up until the next one starts. Save it now if this is the
            right school: the board shows no live numbers until yours is on.
          </p>
        ) : (
          <p className="mt-2 text-slate">You can save it and check again later.</p>
        )}
      </div>
    );
  }
  const where = view.status === "final" ? "Final" : view.status === "before" ? "Not started" : [view.period, view.clock].filter(Boolean).join(", ");
  return (
    <section aria-label="What the feed shows" className="mt-block">
      <p className="text-lead">{where || "On now"}</p>
      <p className="text-slate">{dayText(view.date)}</p>
      <TeamFound ours={away} team={view.away} />
      <TeamFound ours={home} team={view.home} />
    </section>
  );
}

function TeamFound({ ours, team }: { ours: string; team: LiveStats["home"] }) {
  const all = team.matched + team.unmatched.length;
  return (
    <div className="mt-6 border-t border-rule pt-4">
      <h2 className="flex justify-between text-title font-light">
        <span>{ours}</span>
        <span className="tabular-nums">{team.score ?? "No score"}</span>
      </h2>
      <p className="mt-1">{all ? `${team.matched} of ${all} players matched` : "No players in the feed yet"}</p>
      {team.unmatched.length ? (
        <p className="mt-1 text-slate">Left off the board, because the number and last name don&apos;t both match your roster: {team.unmatched.join(", ")}</p>
      ) : null}
    </div>
  );
}
