import { describe, expect, it } from "vitest";
import { cleanTeamNotesPatch } from "@/lib/teamNotes";

describe("a team page's coach and storylines change, checked (Jed, Dec 3)", () => {
  it("tidies the lines, drops blank storylines and makes a blank coach null", () => {
    expect(cleanTeamNotesPatch({ coach: "  Renata   Vasquez ", storylines: [" Won 9  straight ", "", "   "] })).toEqual({
      coach: "Renata Vasquez",
      storylines: ["Won 9 straight"],
    });
    expect(cleanTeamNotesPatch({ coach: "   " })).toEqual({ coach: null });
    expect(cleanTeamNotesPatch({ coach: null })).toEqual({ coach: null });
    expect(cleanTeamNotesPatch({ storylines: [] })).toEqual({ storylines: [] });
    expect(cleanTeamNotesPatch({ color: "#1D4E89" })).toEqual({ color: "#1d4e89" });
    expect(cleanTeamNotesPatch({ color: null })).toEqual({ color: null });
  });

  it("takes one box off by its place and its title, and refuses anything else (Jed, Dec 30)", () => {
    expect(cleanTeamNotesPatch({ removeCard: { at: 0, title: "Staff" } })).toEqual({ removeCard: { at: 0, title: "Staff" } });
    for (const removeCard of [null, "Staff", { at: -1, title: "Staff" }, { at: 1.5, title: "Staff" }, { at: 0 }, { at: 999, title: "Staff" }])
      expect(cleanTeamNotesPatch({ removeCard })).toBeNull();
    // The boxes themselves are never taken from the browser.
    expect(cleanTeamNotesPatch({ cards: [{ kind: "notes" }] })).toBeNull();
  });

  it("refuses more than 8 storylines, one over 120 characters, a coach over 80, wrong types and an empty change", () => {
    expect(cleanTeamNotesPatch({ storylines: Array.from({ length: 9 }, (_, i) => `Line ${i}`) })).toBeNull();
    expect(cleanTeamNotesPatch({ storylines: ["x".repeat(121)] })).toBeNull();
    expect(cleanTeamNotesPatch({ coach: "x".repeat(81) })).toBeNull();
    expect(cleanTeamNotesPatch({ storylines: "Won 9" })).toBeNull();
    expect(cleanTeamNotesPatch({ storylines: [3] })).toBeNull();
    expect(cleanTeamNotesPatch({ coach: 3 })).toBeNull();
    expect(cleanTeamNotesPatch({ color: "navy" })).toBeNull();
    expect(cleanTeamNotesPatch({ color: "#fff" })).toBeNull();
    expect(cleanTeamNotesPatch({})).toBeNull();
    expect(cleanTeamNotesPatch(null)).toBeNull();
    expect(cleanTeamNotesPatch([])).toBeNull();
  });
});
