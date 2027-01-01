// "Gray out what I say" in the … menu (Jed, Jan 1): on until it's turned off, remembered on this laptop.
// Read when the board is drawn and written on the click, never on the voice path (TECH_RULES rule 1).

const KEY = "statcast.gray-when-said";

export function readGraySwitch(): boolean {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}

export function writeGraySwitch(on: boolean): void {
  try {
    if (on) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, "off");
  } catch {
    // Private windows and full storage: it holds for this visit.
  }
}
