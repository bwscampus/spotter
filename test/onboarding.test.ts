import { describe, expect, it } from "vitest";
import { cleanAboutYou, cleanHowHeard, endsOnboarding, HEARD, ROLES, SPORTS, splitOtherSports } from "@/lib/onboarding";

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

describe("onboarding screen 2's choices", () => {
  it("are the spec's five, in order, with a typed follow-up for all but Another announcer", () => {
    expect(HEARD.map((h) => h.label)).toEqual(["Another announcer", "Search engine", "AI", "Social media", "Other"]);
    expect(HEARD.filter((h) => !h.ask).map((h) => h.code)).toEqual(["announcer"]);
  });
});

describe("cleanHowHeard", () => {
  it("keeps the pick and the typed one, tidied", () => {
    expect(cleanHowHeard({ heard: "ai", which: "  Chat \n GPT " })).toEqual({ heard: "ai", which: "Chat GPT" });
    expect(cleanHowHeard({ heard: "other", which: "x".repeat(60) })?.which).toHaveLength(40);
  });

  it("keeps a pick with nothing typed (Not now after the first tap)", () => {
    expect(cleanHowHeard({ heard: "search", which: "   " })).toEqual({ heard: "search", which: null });
  });

  it("drops typing for Another announcer, and for no pick", () => {
    expect(cleanHowHeard({ heard: "announcer", which: "Pat" })).toEqual({ heard: "announcer", which: null });
    expect(cleanHowHeard({ heard: null, which: "Bing" })).toEqual({ heard: null, which: null });
  });

  it("reads a code it doesn't know as no pick", () => {
    expect(cleanHowHeard({ heard: "billboard", which: "I-95" })).toEqual({ heard: null, which: null });
  });

  it.each([null, "ai", { heard: 1, which: "" }, { heard: "ai" }, { heard: "ai", which: "a".repeat(5000) }])(
    "refuses %j, which the screen never sends",
    (input) => {
      expect(cleanHowHeard(input)).toBeNull();
    },
  );
});

describe("endsOnboarding", () => {
  it("is false for the onboarding screens themselves", () => {
    expect(endsOnboarding("/welcome/how-heard?next=%2Fteams")).toBe(false);
    expect(endsOnboarding("/welcome")).toBe(false);
    expect(endsOnboarding("/welcome#top")).toBe(false);
  });
  it("is true anywhere else, so the screen leaves first", () => {
    expect(endsOnboarding("/home")).toBe(true);
    expect(endsOnboarding("/teams?x=1")).toBe(true);
    expect(endsOnboarding("/welcomed")).toBe(true);
    expect(endsOnboarding("/sign-in?next=%2Fwelcome")).toBe(true);
  });
});
