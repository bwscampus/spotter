import { describe, expect, it } from "vitest";
import { cleanEmail, looksLikeEmail } from "@/lib/email/address";

// One check for an email typed anywhere (sign-in, an invite, Contact). The same one the sign-in server makes, so a
// typo is said as a typo and never as "Try again in a moment".

describe("an email someone typed", () => {
  it("takes real ones", () => {
    for (const email of ["todd@gmail.com", "todd.o'brien+games@school.k12.oh.us", "T_1@x-y.co", "9@example.com"])
      expect(looksLikeEmail(email), email).toBe(true);
  });

  it("refuses what the sign-in server refuses", () => {
    for (const email of ["", "todd", "todd@", "todd@gmail", "todd@gmail.c", "todd@@gmail.com", "to dd@gmail.com", "todd@gmail,com", ".todd@gmail.com"])
      expect(looksLikeEmail(email), email).toBe(false);
    for (const email of ["todd..b@gmail.com", "todd.@gmail.com", "josé@gmail.com", "<b>@x.com", "todd@-x.com", `${"x".repeat(250)}@x.com`])
      expect(looksLikeEmail(email), email).toBe(false);
  });

  it("takes off what a phone's keyboard or a copy adds", () => {
    expect(cleanEmail("  todd@gmail.com. ")).toBe("todd@gmail.com");
    expect(cleanEmail("todd@gmail.com,")).toBe("todd@gmail.com");
    expect(cleanEmail("Todd Pike <todd@gmail.com>")).toBe("todd@gmail.com");
    expect(cleanEmail("mailto:todd@gmail.com")).toBe("todd@gmail.com");
    expect(cleanEmail("\u200btodd@gmail.com\u00a0")).toBe("todd@gmail.com");
    // Not a guess at what was meant.
    expect(cleanEmail("todd @gmail.com")).toBe("todd @gmail.com");
  });
});
