import { describe, expect, it } from "vitest";
import { isCronRequest } from "@/lib/server/cronAuth";

const SECRET = "a-made-up-cron-secret-for-tests-0123456789";

describe("the email job's door", () => {
  it("opens for Railway's scheduled service with the secret", () => {
    expect(isCronRequest(`Bearer ${SECRET}`, SECRET)).toBe(true);
    expect(isCronRequest(`  Bearer   ${SECRET} `, SECRET)).toBe(true);
  });

  it("stays shut for anything else", () => {
    expect(isCronRequest(null, SECRET)).toBe(false);
    expect(isCronRequest("", SECRET)).toBe(false);
    expect(isCronRequest(SECRET, SECRET)).toBe(false);
    expect(isCronRequest(`Bearer ${SECRET}x`, SECRET)).toBe(false);
    expect(isCronRequest(`Basic ${SECRET}`, SECRET)).toBe(false);
  });

  it("stays shut when no secret, or a short one, is set", () => {
    expect(isCronRequest("Bearer ", "")).toBe(false);
    expect(isCronRequest("Bearer x", undefined)).toBe(false);
    expect(isCronRequest("Bearer short", "short")).toBe(false);
  });
});
