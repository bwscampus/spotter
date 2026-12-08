import { describe, expect, it } from "vitest";
import { reminderIcs, reminderLabel, reminderTime } from "@/lib/calendar";
import { CONTINUE_LINK_HOURS, continueEmail } from "@/lib/email/continueEmail";

// "Remind me tonight at 7" and the "Continue on your laptop" email (Jed, Dec 2).

const local = (h: number, m = 0) => new Date(2026, 11, 2, h, m);

describe("the reminder", () => {
  it("is tonight at 7 before 7 pm, tomorrow at 7 after", () => {
    expect(reminderTime(local(9))).toEqual({ at: local(19), tonight: true });
    expect(reminderLabel(local(18, 59))).toBe("Remind me tonight at 7");
    expect(reminderLabel(local(19))).toBe("Remind me tomorrow at 7");
    expect(reminderTime(local(22)).at).toEqual(new Date(2026, 11, 3, 19));
  });

  it("is a one-event calendar file with the plain page address and an alert", () => {
    const ics = reminderIcs(local(9), "https://test.thestatcast.com/home", "uid-1");
    expect(ics.split("\r\n")).toEqual(
      expect.arrayContaining([
        "BEGIN:VCALENDAR",
        "BEGIN:VEVENT",
        "UID:uid-1",
        "SUMMARY:Open StatCast on your laptop",
        "URL:https://test.thestatcast.com/home",
        "BEGIN:VALARM",
        "END:VCALENDAR",
      ]),
    );
    expect(ics).toContain(
      `DTSTART:${local(19)
        .toISOString()
        .replace(/[-:]/g, "")
        .replace(/\.\d{3}/, "")}`,
    );
    expect(ics).not.toMatch(/token/i);
  });

  it("escapes iCalendar's special characters", () => {
    expect(reminderIcs(local(9), "https://x.example/a,b;c", "u")).toContain(String.raw`DESCRIPTION:Pick up where you left off: https://x.example/a\,b\;c`);
  });
});

describe("the Continue on your laptop email", () => {
  it("has one button that signs you in, and says how long it lasts", () => {
    const email = continueEmail("https://test.thestatcast.com/api/auth/laptop-handoff/verify?token=abc");
    expect(email.subject).toBe("Continue on your laptop");
    expect(email.html.match(/<a /g)).toHaveLength(1);
    expect(email.html).toContain(">Open StatCast</a>");
    expect(email.text).toContain(`for the next ${CONTINUE_LINK_HOURS} hours`);
    expect(CONTINUE_LINK_HOURS).toBe(24);
  });
});
