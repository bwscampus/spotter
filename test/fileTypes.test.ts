import { strToU8, zipSync } from "fflate";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { detectFile, detectType } from "@/lib/upload/detect";
import { BOARD_ACCEPT, UPLOAD_ACCEPT } from "@/lib/uploadAccept";
import { boardFile } from "@/lib/upload/boardRead";
import { prepare } from "@/lib/upload/prepare";

// Dec 30: every kind of file an announcer might drop either reads, or says what it is. Every name is made up.

const fixture = (name: string) => new Uint8Array(readFileSync(new URL(`./fixtures/uploads/${name}`, import.meta.url)));
const zip = (parts: Record<string, string | Uint8Array>) =>
  new Uint8Array(zipSync(Object.fromEntries(Object.entries(parts).map(([name, part]) => [name, typeof part === "string" ? strToU8(part) : part]))));
/** The start of an old Office file holding `streams`, whose names it keeps in UTF-16. */
const ole = (...streams: string[]) =>
  new Uint8Array([
    ...[0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1],
    ...new Array(504).fill(0),
    ...streams.flatMap((name) => [...name].flatMap((ch) => [ch.charCodeAt(0), 0])),
    ...[0, 0],
  ]);
const paragraph = (text: string) => `<w:p><w:r><w:t>${text}</w:t></w:r></w:p>`;
const picture = () =>
  sharp({ create: { width: 600, height: 800, channels: 3, background: "#ffffff" } })
    .png()
    .toBuffer();

describe("an old Word file (.doc)", () => {
  it("is known from its bytes and read with a table row a line, 0 and 00 apart", async () => {
    const file = fixture("hs-basketball-roster.doc");
    expect(detectType(file)).toBe("doc");
    const [part] = await prepare(file, "doc");
    const lines = (part as { text: string }).text.split("\n");
    expect(lines).toContain("Head Coach: Orla Fennimore");
    expect(lines).toContain("No. | Name | Pos | Yr | Ht | Wt");
    expect(lines).toContain(`0 | Anselm Inverness | G | Fr. | 5'5" | 198`);
    expect(lines).toContain(`00 | Tarek Abernathy | G | So. | 5'3" | 155`);
  });

  it("a damaged one is unreadable, not a crash", async () => {
    await expect(prepare(fixture("hs-basketball-roster.doc").slice(0, 9000), "doc")).rejects.toMatchObject({ code: "unreadable_file" });
  });
});

describe("a damaged .doc never hangs the server", () => {
  it("whose directory leads back to itself is unreadable", async () => {
    const file = Buffer.from(fixture("hs-basketball-roster.doc"));
    const directory = file.readUInt32LE(48);
    // The first sector of the "what comes next" table: two sectors that follow each other forever.
    const table = (file.readUInt32LE(76) + 1) * 512;
    const other = directory === 5 ? 6 : 5;
    file.writeUInt32LE(other, table + directory * 4);
    file.writeUInt32LE(directory, table + other * 4);
    await expect(prepare(new Uint8Array(file), "doc")).rejects.toMatchObject({ code: "unreadable_file" });
  });
});

describe("a Word file (.docx)", () => {
  it("saved by Word on the web, which can name its page document2.xml", async () => {
    const file = zip({ "[Content_Types].xml": "<Types/>", "word/document2.xml": `<w:document>${paragraph("4 Corwin Ellsworth")}</w:document>` });
    expect(detectType(file)).toBe("docx");
    expect(await prepare(file, "docx")).toEqual([{ type: "text", text: "4 Corwin Ellsworth" }]);
  });

  it("brings the page's header, where the team's name often is", async () => {
    const file = zip({
      "word/document.xml": `<w:document>${paragraph("4 Corwin Ellsworth")}</w:document>`,
      "word/header1.xml": `<w:hdr>${paragraph("Tamarack Ridge Timberwolves")}</w:hdr>`,
    });
    expect(await prepare(file, "docx")).toEqual([{ type: "text", text: "Tamarack Ridge Timberwolves\n4 Corwin Ellsworth" }]);
  });

  it("with only a photo of the roster pasted in it sends the photo", async () => {
    const file = zip({ "word/document.xml": `<w:document>${paragraph("Roster")}</w:document>`, "word/media/image1.png": new Uint8Array(await picture()) });
    const parts = await prepare(file, "docx");
    expect(parts[0]).toEqual({ type: "text", text: "Roster" });
    expect((parts[1] as { image_url: { url: string } }).image_url.url).toMatch(/^data:image\/jpeg;base64,/);
  });

  it("with a full roster in it leaves its logo out", async () => {
    const names = Array.from({ length: 12 }, (_, i) => paragraph(`${i} Corwin Ellsworth, Guard, Jr., 5'2", 181`)).join("");
    const file = zip({ "word/document.xml": `<w:document>${names}</w:document>`, "word/media/image1.png": new Uint8Array(await picture()) });
    expect(await prepare(file, "docx")).toHaveLength(1);
  });
});

describe("other pictures", () => {
  it.each(["gif", "tiff", "avif"] as const)("%s is read as a photo", async (type) => {
    const file = new Uint8Array(
      await sharp(await picture())
        [type]()
        .toBuffer(),
    );
    expect(detectType(file)).toBe(type);
    const [part] = await prepare(file, type);
    expect((part as { image_url: { url: string } }).image_url.url).toMatch(/^data:image\/jpeg;base64,/);
  });
});

describe("rich text and web pages keep their words and lose their pictures", () => {
  it("an .rtf's picture data isn't sent", async () => {
    const file = strToU8(`{\\rtf1 4 Corwin Ellsworth\\par {\\pict\\pngblip ${"89504e470d0a1a0a".repeat(20_000)}} 5 Tobin Ashdown}`);
    const [part] = await prepare(file, "text");
    expect((part as { text: string }).text).toContain("4 Corwin Ellsworth");
    expect((part as { text: string }).text).toContain("5 Tobin Ashdown");
    expect((part as { text: string }).text.length).toBeLessThan(200);
  });

  it("a saved web page's built-in picture isn't sent", async () => {
    const file = strToU8(`<table><tr><td>4</td><td>Corwin Ellsworth</td></tr></table><img src="data:image/png;base64,${"iVBORw0KGgo".repeat(30_000)}">`);
    const [part] = await prepare(file, "text");
    expect((part as { text: string }).text).toContain("Corwin Ellsworth");
    expect((part as { text: string }).text.length).toBeLessThan(300);
  });
});

describe("a file that isn't taken says what it is", () => {
  it.each([
    ["an old Excel file", ole("Workbook"), "xls"],
    ["a PowerPoint", zip({ "ppt/presentation.xml": "<p/>" }), "powerpoint"],
    ["an old PowerPoint", ole("PowerPoint Document"), "powerpoint"],
    [
      "an OpenDocument file",
      zip({ mimetype: "application/vnd.oasis.opendocument.text", "content.xml": "<x/>", "META-INF/manifest.xml": "<x/>" }),
      "opendocument",
    ],
    ["a Pages, Numbers or Keynote file", zip({ "Index/Document.iwa": "x", "preview.jpg": "x" }), "apple"],
    ["a zip", zip({ "roster.pdf": "%PDF-1.7" }), "zip"],
    ["a BMP", new Uint8Array([0x42, 0x4d, 0x36, 0, 0, 0, 0, 0, 0, 0, 0x36, 0, 0, 0]), "bmp"],
    ["a saved Outlook email", ole("__properties_version1.0"), "email"],
    [
      "a saved email with its files inside",
      strToU8("From: a@example.com\nMIME-Version: 1.0\nContent-Type: multipart/mixed\n\nContent-Transfer-Encoding: base64\n"),
      "email",
    ],
    ["a Windows link", strToU8("[InternetShortcut]\r\nURL=https://example.com/roster\r\n"), "link"],
    ["a Mac link", strToU8('<?xml version="1.0"?><plist version="1.0"><dict><key>URL</key><string>https://example.com</string></dict></plist>'), "link"],
    ["a Google Docs shortcut from Drive", strToU8('{"":"WARNING! DO NOT EDIT THIS FILE!","doc_id":"abc","email":"a@example.com"}'), "link"],
    ["a phone video", new Uint8Array([0, 0, 0, 0x14, ...strToU8("ftypqt  "), 0, 0, 0, 0]), "media"],
  ])("%s", (_, bytes, format) => {
    expect(detectFile(bytes)).toEqual({ type: null, code: "unsupported_type", format });
  });

  it("an Office file with a password is locked, not a mystery", () => {
    expect(detectFile(ole("EncryptionInfo", "EncryptedPackage"))).toEqual({ type: null, code: "locked_file", format: null });
  });

  it("an old Word file with a password is locked too", async () => {
    const file = fixture("hs-basketball-roster.doc").slice();
    // The document's own "encrypted" flag, in the header that starts with this mark.
    file[Buffer.from(file).indexOf(Buffer.from([0xec, 0xa5])) + 0x0b] |= 0x01;
    await expect(prepare(file, "doc")).rejects.toMatchObject({ code: "locked_file" });
  });

  it("anything else has no name to give", () => {
    expect(detectFile(new Uint8Array([0x00, 0x01, 0x02, 0xff]))).toEqual({ type: null, code: "unsupported_type", format: null });
  });
});

describe("the file picker and the server agree", () => {
  /** A real file of each kind the picker offers. */
  const samples: Record<string, () => Uint8Array | Promise<Uint8Array>> = {
    ".pdf": () => fixture("hs-football-roster.pdf"),
    ".png": () => fixture("hs-football-roster.png"),
    ".webp": () => fixture("hs-football-roster.webp"),
    ".heic": () => fixture("hs-football-roster.heic"),
    ".heif": () => fixture("hs-football-roster.heic"),
    ".xlsx": () => fixture("hs-football-roster.xlsx"),
    ".xlsm": () => fixture("hs-football-roster.xlsx"),
    ".csv": () => fixture("hs-football-roster.csv"),
    ".txt": () => fixture("hs-football-roster.txt"),
    ".tsv": () => strToU8("No\tName\n4\tCorwin Ellsworth"),
    ".rtf": () => strToU8("{\\rtf1 4 Corwin Ellsworth}"),
    ".doc": () => fixture("hs-basketball-roster.doc"),
    ".docx": () => zip({ "word/document.xml": `<w:document>${paragraph("4 Corwin Ellsworth")}</w:document>` }),
    ...Object.fromEntries(
      (["jpg", "jpeg", "gif", "tif", "tiff", "avif"] as const).map((ext) => [
        `.${ext}`,
        async () =>
          new Uint8Array(
            await sharp(await picture())
              [({ jpg: "jpeg", tif: "tiff" } as const)[ext as "jpg"] ?? ext]()
              .toBuffer(),
          ),
      ]),
    ),
  };
  const extensions = (accept: string) => accept.split(",").filter((entry) => entry.startsWith("."));

  it.each(extensions(UPLOAD_ACCEPT))("%s is offered and read", async (extension) => {
    const file = await samples[extension]();
    const type = detectType(file);
    expect(type).not.toBeNull();
    expect((await prepare(file, type!)).length).toBeGreaterThan(0);
  });

  it("never offers every picture there is: the server can't read them all", () => {
    expect(`${UPLOAD_ACCEPT},${BOARD_ACCEPT}`).not.toContain("*");
  });

  it.each(extensions(BOARD_ACCEPT))("a board's picker offers %s and it's read", async (extension) => {
    expect((await boardFile(await samples[extension]())).ok).toBe(true);
  });

  it("a board's picker offers no Word file or spreadsheet, which the server turns away", async () => {
    expect(extensions(BOARD_ACCEPT)).not.toEqual(expect.arrayContaining([".docx"]));
    expect(extensions(BOARD_ACCEPT)).not.toEqual(expect.arrayContaining([".xlsx"]));
    expect(await boardFile(fixture("hs-football-roster.xlsx"))).toEqual({ ok: false, code: "unsupported_type" });
  });
});
