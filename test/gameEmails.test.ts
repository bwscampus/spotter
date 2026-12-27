import { describe, expect, it } from "vitest";
import { SAMPLE_EMAILS } from "@/app/dev/styleguide/emails/fakeEmails";
import { dayBeforeEmail, footerFor, gameName, preGameEmail, type EmailGame, type EmailLinks } from "@/lib/email/gameEmails";
import { TIPS, tipEmail } from "@/lib/email/offSeason";

// The words of the game-day emails Jed approved (Dec 6), with made-up schools.
const links: EmailLinks = { appUrl: "https://test.thestatcast.com", unsubscribe: "https://test.thestatcast.com/unsubscribe?t=x", replies: false };
const game: EmailGame = {
  id: "g1",
  home: "Ashford Glen",
  away: "Kettle Creek",
  neutral: false,
  startsAt: new Date("2026-12-12T03:00:00Z"),
  timeZone: "America/Los_Angeles",
};
const sample = (key: string) => SAMPLE_EMAILS.find((email) => email.key === key)!.email;

describe("game-day emails", () => {
  it("name both schools, away at home, or vs. at a neutral site", () => {
    expect(gameName(game)).toBe("Kettle Creek at Ashford Glen");
    expect(gameName({ ...game, neutral: true })).toBe("Ashford Glen vs. Kettle Creek");
  });

  it("say the day and time in the game's own time zone", () => {
    const email = dayBeforeEmail([game], links);
    expect(email.subject).toBe("Your board for Friday, Kettle Creek at Ashford Glen, is ready");
    expect(email.text).toContain("Friday at 7:00 PM");
    expect(email.html).toContain("/games/g1/test-board");
    expect(preGameEmail([game], links).subject).toBe("Tonight, Kettle Creek at Ashford Glen");
  });

  it("the 90-minute email says to turn on the mic, and its button opens the board (Jed, Dec 6)", () => {
    const email = preGameEmail([game], links);
    expect(email.text).toContain("When you get to the press box, open StatCast on your laptop and turn on your mic.");
    expect(email.text).not.toMatch(/mic check/i);
    expect(email.html).toContain("Open your board");
    expect(email.html).toContain("/games/g1/test-board");
  });

  it("put the day's games in one email", () => {
    expect(sample("day-before-two").subject).toMatch(/^Your boards for Friday are ready: 2 games$/);
    expect(sample("recap-two").subject).toMatch(/: 2 games$/);
  });

  it("each carry the one-click link for their own kind", () => {
    expect(dayBeforeEmail([game], links).html).toContain("Turn off reminder emails");
    expect(sample("recap").html).toContain("Turn off recap emails");
    expect(tipEmail(0, links, "1 Main St").html).toContain("Turn off tips");
  });

  it("invite replies only when a reply address is set", () => {
    expect(footerFor("reminders", links).map((line) => line.text)).not.toContain("Questions? Reply to this email.");
    expect(footerFor("reminders", { ...links, replies: true })[0].text).toBe("Questions? Reply to this email.");
  });

  it("put the mailing address on tips only", () => {
    expect(tipEmail(0, links, "1 Main St").text).toContain("StatCast, 1 Main St");
    expect(
      footerFor("reminders", links, "1 Main St")
        .map((line) => line.text)
        .join(" "),
    ).not.toContain("1 Main St");
  });

  it("escape the schools' names", () => {
    expect(dayBeforeEmail([{ ...game, home: `<script>x</script>` }], links).html).not.toContain("<script>");
  });

  it("have six tips", () => {
    expect(TIPS).toHaveLength(6);
  });
});
