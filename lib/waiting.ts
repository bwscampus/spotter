// =============================================================================
// What each wait says as it goes on (Jed, Dec 29: "All loading stuff refers to
// files. Customize based on scenario"): each names the thing being done, and a
// file only when it was given one. components/ds/Working.tsx draws them.
// =============================================================================

/** [after ms, words], longest first: the first one that has passed shows. */
export type StillWorking = readonly (readonly [number, string])[];
export type Wait = { label: string; hint?: string; still: StillWorking };

/** What someone gave us to read. */
export type Given = "text" | "photo" | "photos" | "pdf" | "sheet" | "file" | "files";

const isPhoto = (file: Pick<File, "name" | "type">) => file.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|heic|heif)$/i.test(file.name);

export function whatsGiven(files: readonly Pick<File, "name" | "type">[]): Given {
  if (files.length === 0) return "text";
  if (files.length > 1) return files.every(isPhoto) ? "photos" : "files";
  const [file] = files;
  if (isPhoto(file)) return "photo";
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) return "pdf";
  return /\.(xlsx?|csv|tsv|ods|numbers)$/i.test(file.name) ? "sheet" : "file";
}

const READING: Record<Given, { name: string; soon: string; long: string }> = {
  text: { name: "what you pasted", soon: "Going through what you pasted.", long: "Still going. The longer the text, the longer this takes." },
  photo: { name: "your photo", soon: "Making out the names and numbers.", long: "Still going. A photo with a lot of small print takes longer." },
  photos: { name: "your photos", soon: "Going through each photo.", long: "Still going. Each photo adds a little time." },
  pdf: { name: "your PDF", soon: "Going through the pages.", long: "Still going. PDFs with more pages take longer." },
  sheet: { name: "your spreadsheet", soon: "Going through the rows.", long: "Still going. Spreadsheets with more rows take longer." },
  file: { name: "your file", soon: "Going through your file.", long: "Still going. Bigger files take longer." },
  files: { name: "your files", soon: "Going through each file.", long: "Still going. Each file adds a little time." },
};

const OPEN = "Keep this page open.";

/** Reading a roster, stats or a schedule. `label` when the page knows what it is ("Reading your roster"). */
export const reading = (given: Given, label = `Reading ${READING[given].name}`): Wait => ({
  label,
  hint: "This may take a few moments.",
  still: [
    [25_000, READING[given].long],
    [8_000, `${READING[given].soon} ${OPEN}`],
  ],
});

export const MAKING_TEAM: Wait = {
  label: "Building your board",
  hint: "Almost there.",
  still: [[8_000, `Still adding the players. ${OPEN}`]],
};

export const UPDATING_TEAM: Wait = {
  label: "Updating the team",
  hint: "Almost there.",
  still: [[8_000, `Still saving the changes. ${OPEN}`]],
};

export const READING_BOARD: Wait = {
  label: "Reading your board",
  hint: "This takes about a minute.",
  still: [
    [40_000, "Still going. Boards with a lot of boxes take longer."],
    [8_000, `Finding every box and where it goes. ${OPEN}`],
  ],
};

/** `kept`: what's safe while the board is drawn again. */
export const redoing = (kept: string): Wait => ({
  label: "Redoing your board",
  hint: `It takes about a minute. ${kept}`,
  still: [
    [40_000, `Still going. ${kept}`],
    [8_000, `Making your changes. ${kept}`],
  ],
});

export const STARTING_GAME: Wait = {
  label: "Starting the game",
  still: [
    [15_000, "This is taking longer than usual. Check your connection."],
    [5_000, "Putting both teams on the board."],
  ],
};

export const OPENING_PROFILE: Wait = { label: "Opening your profile", still: [[8_000, "This is taking longer than usual. Check your connection."]] };
