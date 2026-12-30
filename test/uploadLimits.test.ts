import { readFileSync } from "node:fs";
import { join } from "node:path";
import { strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { cleanEmail } from "@/lib/email/address";
import { docText } from "@/lib/upload/doc";
import { prepare } from "@/lib/upload/prepare";
import { wordPictures, wordText } from "@/lib/upload/word";

// A damaged or oversized file is that person's problem, never the server's: each is read in a moment or refused in one.

const OLD = new Uint8Array(readFileSync(join(process.cwd(), "test/fixtures/uploads/hs-basketball-roster.doc")));
const MB = 1024 * 1024;
const page = (body: string) => strToU8(`<w:document><w:body>${body}</w:body></w:document>`);
const quick = <T>(run: () => T): T => {
  const started = performance.now();
  try {
    return run();
  } finally {
    expect(performance.now() - started).toBeLessThan(3000);
  }
};
const textOf = async (words: string) => {
  const [part] = await prepare(strToU8(words), "text");
  return (part as { text: string }).text;
};

describe("a file far bigger inside than out", () => {
  it("a Word file's pages count together, and so do its headers", () => {
    const big = page(" ".repeat(8 * MB));
    const pages = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`word/document${i || ""}.xml`, big]));
    expect(() => wordText(new Uint8Array(zipSync(pages)))).toThrow();
    const headers = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`word/header${i}.xml`, big]));
    expect(wordText(new Uint8Array(zipSync({ "word/document.xml": page("<w:p><w:r><w:t>0 Jaylen Pruitt</w:t></w:r></w:p>"), ...headers })))).toBe(
      "0 Jaylen Pruitt",
    );
  });

  it("a picture too big to use is left out, not the whole file, and only the largest few are opened", () => {
    const names = Array.from({ length: 9 }, (_, i) => `word/media/image${i}.png`);
    const files = Object.fromEntries(names.map((name, i) => [name, new Uint8Array(1000 + i)]));
    const zip = new Uint8Array(zipSync({ "word/document.xml": page(""), ...files, "word/media/image99.png": new Uint8Array(21 * MB) }));
    expect(wordPictures(zip, "").map((picture) => picture.length)).toEqual([1005, 1006, 1007, 1008]);
  });

  it("an Excel file is refused as damaged", async () => {
    const good = unzipSync(new Uint8Array(readFileSync(join(process.cwd(), "test/fixtures/uploads/hs-football-roster.xlsx"))));
    const more = Object.fromEntries(Array.from({ length: 7 }, (_, i) => [`xl/worksheets/more${i}.xml`, new Uint8Array(10 * MB)]));
    await expect(prepare(new Uint8Array(zipSync({ ...good, ...more })), "xlsx")).rejects.toMatchObject({
      code: "unreadable_file",
    });
  });
});

describe("an old Word file with its insides out of order", () => {
  const edited = (change: (file: Buffer) => void) => {
    const file = Buffer.from(OLD);
    change(file);
    return new Uint8Array(file);
  };

  it("is refused when it lists more of its table than it holds", () => {
    // The list of the table's sectors goes on in a sector of its own, which names the same one 127 times.
    const file = Buffer.concat([Buffer.from(OLD), Buffer.alloc(512)]);
    const id = Math.ceil(OLD.length / 512) - 1;
    const at = (id + 1) * 512;
    for (let i = 0; i < 127; i++) file.writeUInt32LE(file.readUInt32LE(76), at + i * 4);
    file.writeUInt32LE(0xfffffffe, at + 508);
    file.writeUInt32LE(id, 68);
    expect(() => docText(new Uint8Array(file))).toThrow("table");
  });

  it("is still read when its other directory entries say they're the root", () => {
    const text = docText(OLD);
    const again = edited((file) => {
      const start = (file.readUInt32LE(48) + 1) * 512;
      for (let entry = 1; entry < 4; entry++) {
        const at = start + entry * 128;
        const name = file.toString("utf16le", at, at + Math.max(0, file.readUInt16LE(at + 64) - 2));
        if (!/WordDocument|Table/.test(name)) {
          file[at + 66] = 5;
          file.writeUInt32LE(0xffffff, at + 116);
        }
      }
    });
    expect(docText(again)).toBe(text);
  });
});

describe("long runs", () => {
  const RUN = 150_000;
  it("of empty cells don't hold up a Word file", () => {
    const body = `<w:p><w:r>${"<w:tab/>".repeat(RUN)}<w:t>x</w:t></w:r></w:p>`;
    expect(quick(() => wordText(new Uint8Array(zipSync({ "word/document.xml": page(body) }))))).toMatch(/x$/);
  });
  it("of tags that never end don't either", () => {
    for (const piece of ["<w:t ", "<w:tabs>"]) {
      const body = `${piece.repeat(RUN)}<w:p><w:r><w:t>0 Jaylen Pruitt</w:t></w:r></w:p>`;
      expect(
        quick(() => wordText(new Uint8Array(zipSync({ "word/document.xml": page(body) })))),
        piece,
      ).toContain("0 Jaylen Pruitt");
    }
  });
  it("of periods aren't an email address", () => {
    expect(quick(() => cleanEmail(`${".".repeat(RUN * 2)}x`)).length).toBeGreaterThan(254);
  });
});

describe("pictures written out as letters and numbers", () => {
  it("go, however long, and the words around them stay", async () => {
    const line = "89504e470d0a1a0a".repeat(8);
    const text = await textOf(`{\\rtf1 12 Owen Harrow {\\pict\\pngblip\n${`${line}\n`.repeat(80_000)}}\\par 14 Isaac Long}`);
    expect(text).toContain("12 Owen Harrow");
    expect(text).toContain("14 Isaac Long");
    expect(text.length).toBeLessThan(200_000);
    expect(await textOf(`<p>12 Owen Harrow</p><img src="data:image/png;base64,${"iVBORw0KGgo+/A".repeat(5000)}"><p>14 Isaac Long</p>`)).toMatch(
      /^<p>12 Owen Harrow<\/p>.{0,120}<p>14 Isaac Long<\/p>$/,
    );
  });

  it("a block of two-digit stats is not one", async () => {
    const grid = Array.from({ length: 12 }, (_, i) => Array.from({ length: 12 }, (_, k) => 10 + ((i * 7 + k * 13) % 89)).join(" ")).join("\n");
    expect(await textOf(`Harrow\nLong\nBell\n${grid}`)).toContain(grid);
  });
});
