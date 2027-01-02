"use client";

import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { LiveScreen } from "@/components/live/LiveScreen";
import { mineKey } from "@/lib/live/layouts";
import type { BoardTemplate } from "@/lib/live/template";
import { compose } from "@/lib/yourBoard/compose";
import type { Look } from "@/lib/yourBoard/layout";
import { PRESETS } from "@/lib/yourBoard/presets";
import { crowded, FAKE_DATA, FAKE_SPORTS, fakeGame, longNames, OPENED } from "../fakeGames";

const yes = async () => true;
const no = async () => false;
const stay = async () => ({ ok: false as const, message: "This is a sample game." });

/**
 * The real live screen with a made-up game: nothing is saved.
 *   ?sport=basketball|baseball|football|volleyball|ice_hockey  &view=boxes|rows
 *   &open=1 (one player from each team) or player ids ("w-3,c-2")
 *   &save=no (a dragged order fails to save)
 *   &size=60 (a roster this big: the extra players are backups)
 *   &long=1 (storylines as long as they can be)
 *   &names=long (schools, opponents, surnames and a coach with long names), or longest
 *   &data=some|none (one team, or both, with little more than a roster)
 *   &rows=1 (the board of a sport without a prep board: number rows, as soccer has)
 *   &names=1 (it listens, and two of the away team share a last name, the first one picked; the line about their coach is pinned)
 *   &own=1 (someone with a board of their own who never chose: the picker)
 *   &yours=0 (an uploaded board, one of the sport's sample ones by its place in the list)
 *   &look=cell,plain,none (with &yours: its numbers, last names and first names the way another board writes them)
 */
export function PrepDemo() {
  const query = useSearchParams();
  const sport = FAKE_SPORTS.find((s) => s === query.get("sport")) ?? "basketball";
  const view = query.get("view") === "rows" ? "rows" : "boxes";
  const open = query.get("open");
  useEffect(() => {
    // Opened as a tap would, once the board's writer is listening.
    const timer = window.setTimeout(() => {
      for (const id of open === "1" ? OPENED[sport] : (open?.split(",") ?? []))
        document.querySelector<HTMLElement>(`[data-player="${CSS.escape(id)}"]:not([data-open]) [data-face="rest"]`)?.click();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, sport]);
  const data = FAKE_DATA.find((d) => d === query.get("data")) ?? "full";
  const asked = crowded(fakeGame(sport, view, data), Number(query.get("size")) || 0);
  const game = query.get("names")?.startsWith("long") ? longNames(asked, query.get("names") === "longest") : asked;
  if (query.get("rows") === "1") Object.assign(game, { sport: "soccer", layout: "a", builtIn: "a" });
  if (query.get("long") === "1")
    game.rail = game.rail.map((story) => ({ ...story, headline: `${story.headline} ${LONG}`.slice(0, 120), support: LONG.repeat(3).slice(0, 120) }));
  // Everyone is listened for, as on a real game (Jed, Jan 1).
  const voice = ({ id, jersey, first, last }: (typeof asked.away.players)[number]) => ({
    rosterId: id,
    jersey,
    first_name: first,
    last_name: last,
    spoken_forms: [],
    spot_mode: "normal" as const,
  });
  if (query.get("voice") === "1") game.voice = { away: game.away.players.map(voice), home: game.home.players.map(voice), picks: [] };
  if (query.get("names") === "1") {
    const [one, two, ...rest] = game.away.players;
    game.away = { ...game.away, players: [one, { ...two, last: one.last, who: undefined }, ...rest] };
    game.voice = { away: game.away.players.map(voice), home: game.home.players.map(voice), picks: [one.id] };
    const about = game.rail.find((story) => story.side === "away" && !story.playerId);
    game.rail = game.rail.map((story) => (story === about ? { ...story, headline: game.away.storylines[0], support: "" } : story));
  }
  const design = PRESETS[sport][Number(query.get("yours") ?? NaN)];
  const drawn = design ? compose(design.facts) : null;
  const [number, name, first] = (query.get("look")?.split(",") ?? []) as [Look["number"]?, Look["name"]?, Look["first"]?];
  const uploaded = drawn && number && name && first ? { ...drawn, look: { ...drawn.look, number, name, first } } : drawn;
  const own =
    query.get("own") === "1"
      ? { layout: null, boards: [{ id: MINE, name: "My old board", template: ownTemplate(sport) }] }
      : uploaded
        ? { layout: mineKey(MINE), boards: [{ id: MINE, name: "My board", template: uploaded }] }
        : {};
  return (
    <LiveScreen
      key={`${sport}-${view}`}
      game={{ ...game, ...own }}
      endGame={stay}
      rememberLayout={yes}
      pickName={yes}
      saveOrder={query.get("save") === "no" ? no : yes}
    />
  );
}

const MINE = "00000000-0000-4000-8000-000000000001";
const LONG = "and nobody from either school has come close to that since 2011, ";

const ownTemplate = (sport: string): BoardTemplate => ({
  sport,
  stats: [],
  columns: 3,
  order: "number",
  units: false,
  notes: "small",
  lines: "heavy",
  corners: "square",
  type: "condensed",
  density: "tight",
});
