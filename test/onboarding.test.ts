import { describe, expect, it } from "vitest";
import { cleanAboutYou, ROLES, SPORTS, splitOtherSports } from "@/lib/onboarding";

// Onboarding screen 1 (SPEC, User Onboarding): what the screen offers, and how
// its answers are cleaned before they're saved.

const base = { name: "Dana Ruiz", sports: [] as string[], otherSports: "", roles: [] as string[] };

describe("what the screen offers", () => {
  it("is the spec's five sports, then its dotted coming-soon ones and Other", () => {
    expect(SPORTS.filter((s) => !s.soon).map((s) => s.label)).toEqual(["Football", "Basketball", "Ice hockey", "Volleyball", "Baseball"]);
    expect(SPORTS.filter((s) => s.soon).map((s) => s.label)).toEqual(["Soccer", "Softball", "Lacrosse", "Water polo", "Other"]);
  });

  it("asks PA, Play-by-play or Color", () => {
    expect(ROLES.map((r) => r.label)).toEqual(["PA", "Play-by-play", "Color"]);
  });
});

describe("splitOtherSports", () => {
  it("splits at commas, semicolons and new lines, trimmed", () => {
    expect(splitOtherSports(" Wrestling, track and field;  cross country\nrugby ")).toEqual(["Wrestling", "track and field", "cross country", "rugby"]);
  });

  it("drops blanks and repeats, case ignored", () => {
    expect(splitOtherSports("Rugby,, rugby , ,RUGBY")).toEqual(["Rugby"]);
  });

  it("cuts each to 40 characters and keeps at most 10", () => {
    expect(splitOtherSports("x".repeat(60))[0]).toHaveLength(40);
    expect(splitOtherSports(Array.from({ length: 14 }, (_, i) => `Sport ${i}`).join(","))).toHaveLength(10);
  });
});

describe("cleanAboutYou", () => {
  it("keeps known codes once each, in the order picked", () => {
    expect(cleanAboutYou({ ...base, sports: ["volleyball", "football", "volleyball", "curling"], roles: ["color", "referee", "color"] })).toMatchObject({
      sports: ["volleyball", "football"],
      roles: ["color"],
    });
  });

  it("keeps coming-soon picks", () => {
    expect(cleanAboutYou({ ...base, sports: ["soccer", "water_polo"] })?.sports).toEqual(["soccer", "water_polo"]);
  });

  it("keeps Other's line only when Other is picked", () => {
    expect(cleanAboutYou({ ...base, sports: ["other"], otherSports: "Rugby, wrestling" })?.otherSports).toEqual(["Rugby", "wrestling"]);
    expect(cleanAboutYou({ ...base, sports: ["football"], otherSports: "Rugby" })?.otherSports).toEqual([]);
  });

  it("tidies the name, and reads an empty one as 'keep the name we have'", () => {
    expect(cleanAboutYou({ ...base, name: "  Dana \n Ruiz  " })?.name).toBe("Dana Ruiz");
    expect(cleanAboutYou({ ...base, name: "   " })?.name).toBeNull();
    expect(cleanAboutYou({ ...base, name: "a".repeat(200) })?.name).toHaveLength(80);
  });

  it.each([
    null,
    "x",
    1,
    { ...base, name: 5 },
    { ...base, sports: "football" },
    { ...base, roles: [1] },
    { ...base, otherSports: null },
    { ...base, name: "a".repeat(5000) },
  ])("refuses %j, which the screen never sends", (input) => {
    expect(cleanAboutYou(input)).toBeNull();
  });
});
