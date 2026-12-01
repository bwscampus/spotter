import type { BoardStory } from "@/lib/board/types";

// =============================================================================
// Sample storylines for the website demo's board, about the made-up practice
// teams (./players.ts). The real storyline engine arrives in build phase 8;
// these only show what the rail looks like. Made-up data only.
// =============================================================================

export const DEMO_STORIES: readonly BoardStory[] = [
  {
    id: "demo-vr22",
    about: "A",
    playerKey: "practice-vr22",
    headline: "Castellano 57 yards from 1,000",
    detail: "Four 100-yard games",
    sentence: "Castellano needs 57 yards to reach 1,000 for the season. He has four 100-yard games.",
    source: "Valley Ridge season stats",
  },
  {
    id: "demo-vr7",
    about: "A",
    playerKey: "practice-vr7",
    headline: "Whitford: TD pass in 9 straight",
    detail: "19 touchdowns, 4 interceptions",
    sentence: "Whitford has thrown a touchdown pass in 9 straight games.",
    source: "Valley Ridge game logs",
  },
  {
    id: "demo-hp11",
    about: "H",
    playerKey: "practice-hp11",
    headline: "Okonkwo 1.5 sacks from the record",
    detail: "8.5 sacks; the school record is 10",
    sentence: "Okonkwo has 8.5 sacks, 1.5 shy of the Harbor Prep single-season record of 10.",
    source: "Harbor Prep stats, record book",
  },
  {
    id: "demo-series",
    about: "game",
    playerKey: null,
    headline: "Harbor Prep won the last three",
    detail: "All by a touchdown or less",
    sentence: "Harbor Prep has won the last three meetings, all by a touchdown or less.",
    source: "Your note",
  },
];
