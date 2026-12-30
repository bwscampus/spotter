import type { LiveTeam } from "@/lib/live/board";
import type { RailStory } from "@/lib/storylines/types";
import { addable, adding, edit, type Add } from "./edit";
import { nextGames } from "./info";
import type { BoardLayout } from "./layout";
import { cast, groupsOf, planBoard } from "./plan";

// What "Add a box" can offer: a box with nothing in it for these teams isn't
// drawn, so adding it would look like nothing happened, and it couldn't be
// clicked to take it off again.

export function addableFor(layout: BoardLayout, game: { away: LiveTeam; home: LiveTeam; rail: readonly RailStory[] }): Add[] {
  const teams = { away: game.away, home: game.home, ball: "away" as const };
  return addable(layout).filter((what) => {
    const made = edit(layout, adding(layout, what));
    if (made.refused.length) return false;
    const who = cast(layout.sport, teams);
    const groups = { a: groupsOf(made.layout, "a", who.a.team, who.a.unit, null), b: groupsOf(made.layout, "b", who.b.team, who.b.unit, null) };
    return planBoard(made.layout, teams, { groups, rail: game.rail }).items.some((item) => {
      if (what === "storylines") return item.is === "stories";
      if (what === "matchup") return item.is === "matchup";
      if (what === "upcoming") return item.is === "team" && item.shows.includes("next") && nextGames(item.team).length > 0;
      return !item.spare && (item.kinds ?? []).includes(what);
    });
  });
}
