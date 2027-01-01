import { afterEach, describe, expect, it, vi } from "vitest";
import { OFFLINE } from "@/lib/uploadWhy";
import { SIGNED_OUT_NOTE } from "@/lib/usage/limits";
import { whyNotSaved } from "@/lib/whyNotSaved";

// Why a save failed: the two reasons an announcer can fix, else the screen's own line.

afterEach(() => vi.unstubAllGlobals());
const answers = (response: () => Promise<Response>) => vi.stubGlobal("fetch", vi.fn(response));

describe("whyNotSaved", () => {
  it("says there's no internet, without asking the server", async () => {
    vi.stubGlobal("navigator", { onLine: false });
    answers(() => Promise.reject(new Error("asked")));
    expect(await whyNotSaved("Try again.")).toBe(OFFLINE);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("says they've been signed out", async () => {
    answers(async () => Response.json(null));
    expect(await whyNotSaved("Try again.")).toBe(SIGNED_OUT_NOTE);
  });

  it("keeps the screen's own line for anything else", async () => {
    answers(async () => Response.json({ session: {}, user: {} }));
    expect(await whyNotSaved("Try again.")).toBe("Try again.");
    answers(async () => new Response("no", { status: 500 }));
    expect(await whyNotSaved("Try again.")).toBe("Try again.");
    answers(() => Promise.reject(new Error("down")));
    expect(await whyNotSaved("Try again.")).toBe("Try again.");
  });
});
