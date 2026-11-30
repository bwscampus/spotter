import { describe, expect, it } from "vitest";
import { MORE_SPORTS, otherLabel, sportOptions, startingSport } from "@/lib/rosters/sportOptions";
import { isOffered, OFFERED_SPORTS, SPORTS } from "@/lib/rosters/types";

// A new team's Sport list (Nov 3): the announcer's own sports first, "Other
// sports..." for the rest, and one sport starts picked. Since Nov 29 only the
// offered sports are listed (docs/SPEC.md section 1), plus an old team's own
// hidden sport.

const values = (options: ReturnType<typeof sportOptions>) => options.map((option) => option.value);

describe("the offered sports", () => {
  it("are football, basketball, ice hockey, volleyball and baseball, in that order", () => {
    expect([...OFFERED_SPORTS]).toEqual(["football", "basketball", "ice_hockey", "volleyball", "baseball"]);
  });

  it("hide soccer, softball, water polo, lacrosse and other, which stay sports the code knows", () => {
    for (const sport of ["soccer", "softball", "water_polo", "lacrosse", "other"]) {
      expect(isOffered(sport), sport).toBe(false);
      expect(SPORTS as readonly string[]).toContain(sport);
    }
    for (const sport of OFFERED_SPORTS) expect(isOffered(sport), sport).toBe(true);
  });
});

describe("the Sport list on a new team", () => {
  it("is every offered sport for an announcer who picked none", () => {
    expect(values(sportOptions([], "", false))).toEqual([...OFFERED_SPORTS]);
    expect(startingSport([])).toBe("");
  });

  it("lists the announcer's sports first, in the usual order, then Other sports", () => {
    const options = sportOptions(["basketball", "football"], "", false);
    expect(values(options)).toEqual(["football", "basketball", MORE_SPORTS]);
    expect(options.at(-1)?.label).toBe("Other sports...");
  });

  it("opens the offered list after Other sports, the announcer's still first, and never a hidden sport", () => {
    const all = values(sportOptions(["volleyball", "ice_hockey"], "", true));
    expect(all).toEqual(["ice_hockey", "volleyball", "football", "basketball", "baseball"]);
    expect(all).not.toContain(MORE_SPORTS);
  });

  it("leaves a hidden sport out even when the announcer picked it before it was hidden", () => {
    expect(values(sportOptions(["soccer", "football"], "", false))).toEqual(["football", MORE_SPORTS]);
    expect(values(sportOptions(["soccer"], "", false))).toEqual([...OFFERED_SPORTS]);
    expect(startingSport(["soccer"])).toBe("");
    expect(startingSport(["soccer", "football"])).toBe("football");
  });

  it("always shows the sport the team has: an old lacrosse team still says Lacrosse", () => {
    expect(values(sportOptions(["football"], "lacrosse", false))).toEqual(["football", "lacrosse", MORE_SPORTS]);
    expect(values(sportOptions([], "lacrosse", false))).toEqual([...OFFERED_SPORTS, "lacrosse"]);
    expect(values(sportOptions(["football"], "lacrosse", true))).toEqual([...OFFERED_SPORTS, "lacrosse"]);
    expect(sportOptions([], "volleyball", false).find((option) => option.value === "volleyball")?.label).toBe("Volleyball");
  });

  it("starts a new team on the announcer's one sport, and on none for two or more", () => {
    expect(startingSport(["football"])).toBe("football");
    expect(startingSport(["ice_hockey"])).toBe("ice_hockey");
    expect(startingSport(["football", "basketball"])).toBe("");
  });

  it("needs no Other sports option when every offered sport is already listed", () => {
    expect(values(sportOptions([...SPORTS], "", false))).toEqual([...OFFERED_SPORTS]);
  });

  it("calls an old team's Other by the announcer's own sport, and offers Other to no new team", () => {
    const old = sportOptions(["football"], "other", false, ["Wrestling"]);
    expect(old).toEqual([
      { value: "football", label: "Football" },
      { value: "other", label: "Wrestling" },
      { value: MORE_SPORTS, label: "Other sports..." },
    ]);
    expect(startingSport(["other"])).toBe("");
    expect(values(sportOptions(["other"], "", true))).not.toContain("other");
    expect(otherLabel([])).toBe("Other");
    expect(otherLabel(["Ice hockey", "Wrestling"])).toBe("Other (Ice hockey, Wrestling)");
    expect(otherLabel(["Ice hockey", "Wrestling", "Golf", "Tennis"])).toBe("Other (Ice hockey, Wrestling, Golf, ...)");
  });
});

describe("a roster read", () => {
  it("fills in an offered sport, and never a hidden one: the announcer picks", async () => {
    const { EMPTY_TEAM, mergeTeam } = await import("@/lib/rosters/editor");
    expect(mergeTeam(EMPTY_TEAM, { sport: "basketball" }).sport).toBe("basketball");
    expect(mergeTeam(EMPTY_TEAM, { sport: "lacrosse" }).sport).toBe("");
    expect(mergeTeam(EMPTY_TEAM, { sport: "lacrosse", school: "Northfield" }).school).toBe("Northfield");
  });
});
